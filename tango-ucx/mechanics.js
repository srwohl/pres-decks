/* Stream mechanics slides.

   Each simulation replays a script against a small model of the library's own rules, so what the
   audience sees is what the transport does:
     Receiver  Sub::assemble, Sub::deliver, Sub::release_pass, Sub::credit_pass
               (src/transport/subscription.cpp)
     Router    Pub::grant_pass, Pub::route_pass, Pub::puller (src/transport/publisher.cpp)
     PackedRouter  the same for an opaque stream's pullers: place and ring_room
               (src/transport/tables.h), Pub::send_frame, Sub::assemble, Sub::credit_pass
     plan()    plan_subscription (src/transport/memory.cpp)
   Steps follow hidden fragments, so the presenter's clicker drives them and the PDF export,
   which shows every fragment, shows the last step. */
(() => {
  const printing = () =>
    document.documentElement.classList.contains('print-pdf') || /print-pdf/.test(location.search);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const current = slide => Reveal.isReady?.() && Reveal.getCurrentSlide() === slide;

  // Adds `count` hidden fragments to the slide and calls render(step, animate) whenever the number
  // shown changes. Rendering is a pure function of the step, so stepping back works too.
  function stepped(slide, count, render) {
    for (let i = 0; i < count; i++) {
      const driver = document.createElement('span');
      driver.className = 'fragment step-driver';
      driver.setAttribute('aria-hidden', 'true');
      slide.append(driver);
    }
    let shown = -1;
    const update = () => {
      const step = printing() ? count : slide.querySelectorAll('.step-driver.visible').length;
      if (step === shown) return;
      const animate = step === shown + 1 && current(slide) && !printing() && !reducedMotion.matches;
      shown = step;
      render(step, animate);
    };
    for (const event of ['ready', 'fragmentshown', 'fragmenthidden', 'slidechanged']) Reveal.on(event, update);
    update();
  }

  // A message token that travels between two elements of a positioned layer.
  function fly(layer, label, from, to, className, delay = 0) {
    const token = document.createElement('span');
    token.className = className;
    token.textContent = label;
    token.setAttribute('aria-hidden', 'true');
    const bounds = layer.getBoundingClientRect();
    const scale = bounds.width / layer.offsetWidth || 1;
    const centre = element => {
      const rect = element.getBoundingClientRect();
      return [(rect.left + rect.width / 2 - bounds.left) / scale, (rect.top + rect.height / 2 - bounds.top) / scale];
    };
    const [x0, y0] = centre(from);
    const [x1, y1] = centre(to);
    token.style.left = `${x0}px`;
    token.style.top = `${y0}px`;
    token.style.opacity = '0';
    layer.append(token);
    const end = `translate(calc(-50% + ${x1 - x0}px), calc(-50% + ${y1 - y0}px))`;
    const animation = token.animate([
      { transform: 'translate(-50%, -50%)', opacity: 1 },
      { transform: end, opacity: 1, offset: 0.85 },
      { transform: end, opacity: 0 }
    ], { duration: 1200, delay, easing: 'ease-in-out' });
    animation.onfinish = () => token.remove();
  }
  const clearTokens = layer => layer.querySelectorAll('.j-header').forEach(token => token.remove());

  const range = (first, last) => (first === last ? `#${first}` : `#${first}–#${last}`);
  const slots = (first, n) => (n === 1 ? `slot ${first}` : `slots ${first}–${first + n - 1}`);

  /* ---------------------------------------------------------------- Receiver model */

  class Receiver {
    constructor({ depth, batch, maxWait, every = true }) {
      Object.assign(this, { depth, batch, maxWait, every });
      this.slots = Array.from({ length: depth }, () => ({ state: 'free' }));
      this.sent = 0;       // as the publisher counts them for this session
      this.assembled = 0;  // the next sequence to put in a batch
      this.credited = 0;   // cumulative credit
      this.now = 0;
      this.first = null;   // when the pending batch's first frame was seen (max_wait)
      this.queue = [];
      this.batches = [];
      this.copies = [];
      this.delivered = []; // batches delivered by the current step
      this.credit = null;  // a credit message sent by the current step
    }
    slot(sequence) { return this.slots[sequence % this.depth]; }
    room() { return this.depth - (this.sent - this.credited); }
    batchNamed(name) { return this.batches.find(b => b.name === name); }
    arrive(index, { rdma = false } = {}) {
      if (this.room() <= 0) throw new Error(`no room for #${index}`);
      const sequence = this.sent++;
      Object.assign(this.slot(sequence), { state: rdma ? 'receiving' : 'landed', sequence, index, batch: null });
      this.assemble();
    }
    complete(sequence) {
      this.slot(sequence).state = 'landed';
      this.assemble();
    }
    tick(ms) {
      this.now += ms;
      this.assemble();
    }
    // Sub::assemble: consecutive landed frames from the next sequence, never past the ring's end.
    assemble() {
      for (;;) {
        const k = this.assembled % this.depth;
        const cap = Math.min(this.batch, this.depth - k);
        let n = 0;
        while (n < cap && this.slots[k + n].state === 'landed' && this.slots[k + n].sequence === this.assembled + n) n++;
        if (!n) return;
        if (this.first === null) this.first = this.now;
        const full = this.assembled + n === this.credited + this.depth;
        if (n < cap && !full && this.now - this.first < this.maxWait) return;
        const reasons = [];
        if (n === this.batch) reasons.push('size');
        if (n === cap && cap < this.batch) reasons.push('end');
        if (full) reasons.push('full');
        if (!reasons.length) reasons.push('wait');
        this.deliver(k, n, reasons);
      }
    }
    deliver(k, n, reasons) {
      const batch = {
        name: String.fromCharCode(65 + this.batches.length), k, n, sequence: this.assembled,
        first: this.slots[k].index, last: this.slots[k + n - 1].index, state: 'queued', views: [], reasons
      };
      for (let i = 0; i < n; i++) Object.assign(this.slots[k + i], { state: 'queued', batch });
      this.assembled += n;
      this.first = null;
      if (!this.every) this.queue.splice(0).forEach(old => this.release(old)); // latest: replaced
      this.batches.push(batch);
      this.queue.push(batch);
      this.delivered.push(batch);
    }
    waiting() {
      const k = this.assembled % this.depth;
      return this.first !== null && this.slots[k].state === 'landed' ? this.now - this.first : null;
    }
    read(view) {
      const batch = this.queue.shift();
      batch.state = 'held';
      batch.views = [view];
      this.mark(batch, 'held');
      return batch;
    }
    view(name, view) { this.batchNamed(name).views.push(view); }
    drop(name, views) {
      const batch = this.batchNamed(name);
      batch.views = batch.views.filter(v => !views.includes(v));
      if (!batch.views.length) this.release(batch);
    }
    copy(name, as) {
      const batch = this.batchNamed(name);
      this.copies.push({ name: as, of: batch.name, first: batch.first, last: batch.last, n: batch.n });
    }
    release(batch) {
      batch.state = 'released';
      this.mark(batch, 'released');
      this.creditPass();
    }
    mark(batch, state) {
      for (let i = 0; i < batch.n; i++) this.slots[batch.k + i].state = state;
    }
    // Sub::credit_pass: credit covers released slots in sequence order only.
    creditPass() {
      let c = this.credited;
      while (c < this.assembled && this.slot(c).state === 'released') {
        Object.assign(this.slot(c), { state: 'free', batch: null });
        c++;
      }
      if (c === this.credited) return;
      this.credited = this.credit = c;
      for (const batch of this.batches)
        if (batch.state === 'released' && batch.sequence + batch.n <= c) batch.state = 'gone';
    }
  }

  // Replays steps 0..step of a script. Each step's run(receiver) changes the model.
  function replay(config, script, step) {
    const receiver = new Receiver(config);
    for (let i = 0; i <= step; i++) {
      receiver.delivered = [];
      receiver.credit = null;
      script[i].run(receiver);
    }
    return receiver;
  }

  function buildReceiver(root, depth) {
    const gap = 6;
    const unit = `((100% - ${(depth - 1) * gap}px) / ${depth})`;
    const left = k => `calc(${k} * (${unit} + ${gap}px))`;
    const centre = k => `calc(${k} * (${unit} + ${gap}px) + ${unit} / 2)`;
    root.innerHTML = `
      <div class="rx-pub"><span>Publisher's count for this session:</span>
        <span>sent <b data-f="sent"></b></span><span>credited <b data-f="credited"></b></span>
        <span class="rx-room" data-f="room"></span></div>
      <div class="rx-ring" style="--depth: ${depth}">
        ${Array.from({ length: depth }, (_, k) =>
          `<div class="rx-slot free"><div class="px"></div><div class="rec"></div><span class="rx-slotnum">slot ${k}</span></div>`).join('')}
      </div>
      <div class="rx-pointers">
        <span class="rx-pointer assembly"></span><span class="rx-pointer credit"></span>
      </div>
      <div class="rx-legend">
        <span><i style="background:#e6eff9;border:2px solid #1c5fa8"></i>landed</span>
        <span><i style="background:#1c5fa8"></i>in a queued batch</span>
        <span><i style="background:#aa570e"></i>held by a view</span>
        <span><i style="background:#dfe3e8;border:2px solid #9aa6b4"></i>released, awaiting credit</span>
        <span><i style="border:2px dashed #c5ceda"></i>free</span>
      </div>`;
    const ring = root.querySelector('.rx-ring');
    const slotEls = [...ring.querySelectorAll('.rx-slot')];
    const field = name => root.querySelector(`[data-f="${name}"]`);
    const [assemblyPointer, creditPointer] = root.querySelectorAll('.rx-pointer');
    const brackets = new Map();
    let previousCredit = 0;

    return function render(receiver, animate) {
      receiver.slots.forEach((slot, k) => {
        const element = slotEls[k];
        element.className = `rx-slot ${slot.state}`;
        const [px, rec] = element.children;
        if (slot.state === 'free') {
          px.innerHTML = '';
          rec.textContent = '';
        } else {
          px.innerHTML = slot.state === 'receiving'
            ? `RDMA<small>seq ${slot.sequence}</small>`
            : `#${slot.index}<small>seq ${slot.sequence}</small>`;
          rec.textContent = `record #${slot.index}`;
        }
      });
      const live = receiver.batches.filter(b => b.state !== 'gone');
      for (const [name, element] of brackets)
        if (!live.some(b => b.name === name)) { element.remove(); brackets.delete(name); }
      for (const batch of live) {
        let element = brackets.get(batch.name);
        if (!element) {
          element = document.createElement('div');
          element.innerHTML = '<span></span>';
          ring.append(element);
          brackets.set(batch.name, element);
        }
        element.className = `rx-batch ${batch.state}`;
        element.style.left = left(batch.k);
        element.style.width = `calc(${batch.n} * ${unit} + ${(batch.n - 1) * gap}px)`;
        element.firstChild.textContent = `${batch.name} · ${batch.n} frame${batch.n > 1 ? 's' : ''}`;
      }
      field('sent').textContent = receiver.sent;
      field('credited').textContent = receiver.credited;
      const room = receiver.room();
      field('room').textContent = room ? `room ${room}` : 'room 0 · no grant';
      field('room').classList.toggle('none', !room);

      const pending = receiver.waiting();
      const point = (pointer, k, text) => {
        const right = k >= receiver.depth / 2;
        pointer.style.left = centre(k);
        pointer.classList.toggle('right', right);
        pointer.textContent = right ? `${text} ▲` : `▲ ${text}`;
      };
      point(assemblyPointer, receiver.assembled % receiver.depth, pending === null
        ? `next to assemble: seq ${receiver.assembled}`
        : `seq ${receiver.assembled}: max_wait ${pending} of ${receiver.maxWait} ms`);
      point(creditPointer, receiver.credited % receiver.depth, `credit: ${receiver.credited}`);

      if (animate && receiver.credit !== null && receiver.credit !== previousCredit)
        fly(root, `Credit ${receiver.credit} →`, creditPointer, field('room'), 'j-header credit');
      previousCredit = receiver.credited;
    };
  }

  function batchCard(batch, receiver, extra = '') {
    const shape = `(${batch.n}, 1024, 1024)`;
    return `<div class="rx-card ${batch.state}"><b>${batch.name}</b> · ${range(batch.first, batch.last)} · ${slots(batch.k, batch.n)}${extra}<br/>batch.array ${shape}</div>`;
  }

  /* ---------------------------------------------------------------- Batch assembly slide */

  const assemblyConfig = { depth: 8, batch: 4, maxWait: 10 };
  const assemblyScript = [
    {
      run: () => {},
      caption: 'Eight slots, two whole batches of four. Frames arrive in sequence order, and <b>sequence mod 8</b> picks the slot.'
    },
    {
      run: r => [0, 1, 2, 3].forEach(i => r.arrive(i)),
      caption: '#0–#3 land. Four consecutive frames from the next sequence: <b>batch A is complete</b> and queued for <code>read()</code>.'
    },
    {
      run: r => { r.arrive(4); r.arrive(5); r.tick(6); },
      caption: '#4 and #5 land, then the source pauses. Two of four: the assembler <b>waits</b>, and the max_wait clock runs from the first of them.'
    },
    {
      run: r => r.tick(4),
      caption: '10 ms have passed. <b>Batch B is delivered short</b>, with the 2 frames it has. The batch size is a maximum.'
    },
    {
      run: r => { r.arrive(6, { rdma: true }); r.arrive(7); },
      caption: '#6 is large and arrives by RDMA; #7 lands first. Assembly goes in sequence order, so it <b>waits for slot 6</b>.'
    },
    {
      run: r => r.complete(6),
      caption: '#6 lands. Only 2 slots remain before the ring\'s end, so <b>batch C stops there</b>: its frames stay one contiguous array. The ring is now full.'
    }
  ];

  const assemblySlide = document.getElementById('batch-assembly');
  if (assemblySlide) {
    const render = buildReceiver(document.getElementById('assembly-rx'), assemblyConfig.depth);
    const caption = document.getElementById('assembly-caption');
    const rules = [...document.querySelectorAll('#assembly-rules li')];
    const queue = document.getElementById('assembly-queue');
    stepped(assemblySlide, assemblyScript.length - 1, (step, animate) => {
      const receiver = replay(assemblyConfig, assemblyScript, step);
      render(receiver, animate);
      caption.innerHTML = assemblyScript[step].caption;
      const reasons = new Set(receiver.delivered.flatMap(b => b.reasons));
      rules.forEach(li => li.classList.toggle('on', reasons.has(li.dataset.rule)));
      queue.innerHTML = receiver.queue.length
        ? receiver.queue.map(b => batchCard(b, receiver)).join('')
        : '<div class="rx-card empty">nothing to read yet</div>';
    });
  }

  /* ---------------------------------------------------------------- Release and credit slide */

  const creditScript = [
    {
      run: r => assemblyScript.forEach(s => s.run(r)),
      line: -1,
      caption: 'Where the previous slide ended: three batches queued, all 8 slots in use. The publisher has <b>no room</b> for this session, so for every delivery the device gets no slot.'
    },
    { run: r => r.read('a'), line: 1, caption: '<code>read()</code> hands over A. The batch <b>borrows</b> slots 0–3: nothing was copied.' },
    { run: r => r.read('b'), line: 2, caption: 'B is read too. The application now holds two batches.' },
    { run: r => r.view('B', 'pixels'), line: 3, caption: 'A NumPy array is a <b>view</b>. It holds B\'s slots as long as the batch object does.' },
    {
      run: r => r.drop('B', ['b', 'pixels']),
      line: 4,
      caption: 'B\'s last view is gone, so B is <b>released</b>. Credit stays at 0: it covers sequences in order, and A still holds 0–3.'
    },
    { run: r => r.copy('A', 'keep'), line: 5, caption: '<code>copy()</code> makes application-owned memory. It <b>holds no slots</b>.' },
    {
      run: r => r.drop('A', ['a']),
      line: 6,
      caption: 'A is released. Slots 0–5 are now a released run from the oldest: <b>credit jumps to 6</b> in one message.'
    },
    {
      run: r => [8, 9, 10, 11, 12, 13].forEach(i => r.arrive(i)),
      line: -1,
      caption: 'With room for 6, the publisher sends #8–#13. D is a full batch. E is delivered at once with 2 frames: <b>the ring is full</b>, so waiting gains nothing.'
    }
  ];

  const creditSlide = document.getElementById('release-credit');
  if (creditSlide) {
    const render = buildReceiver(document.getElementById('credit-rx'), assemblyConfig.depth);
    const caption = document.getElementById('credit-caption');
    const lines = [...document.querySelectorAll('#credit-code .line')];
    const held = document.getElementById('credit-held');
    stepped(creditSlide, creditScript.length - 1, (step, animate) => {
      const receiver = replay(assemblyConfig, creditScript, step);
      render(receiver, animate);
      caption.innerHTML = creditScript[step].caption;
      lines.forEach((line, i) => line.classList.toggle('on', i === creditScript[step].line));
      const cards = receiver.batches.filter(b => b.state === 'held').map(b =>
        `<div class="rx-card held"><b>${b.name}</b> · ${slots(b.k, b.n)} · held by <code>${b.views.join('</code>, <code>')}</code></div>`);
      for (const copy of receiver.copies)
        cards.push(`<div class="rx-card copy"><b>${copy.name}</b> · copy of ${copy.of}, ${range(copy.first, copy.last)} · holds no slots</div>`);
      held.innerHTML = cards.length ? cards.join('') : '<div class="rx-card empty">nothing yet</div>';
    });
  }

  /* ---------------------------------------------------------------- Delivery routing slide */

  class Router {
    constructor(lanes, rangeFrames) {
      this.lanes = lanes.map(lane => ({ ...lane, sent: 0, credited: 0, cells: new Map(), passed: new Set() }));
      this.rangeFrames = rangeFrames;
      this.next = 0;
      this.holders = new Map(); // range -> puller
      this.lastTaker = -1;
      this.wait = null;
    }
    used(lane) { return lane.sent - lane.credited; }
    lane(name) { return this.lanes.find(lane => lane.name === name); }
    publish(count) {
      for (let i = 0; i < count; i++) if (!this.grant()) return;
    }
    // Pub::grant_pass and Pub::route_pass for one slot, granted and published at once.
    grant() {
      const index = this.next;
      const blocker = this.lanes.find(lane => lane.kind === 'every' && this.used(lane) >= lane.depth);
      if (blocker) {
        this.wait = { index, by: blocker.name };
        return false;
      }
      const pullers = this.lanes.filter(lane => lane.kind === 'pull');
      let holder = null;
      if (pullers.length) {
        const r = Math.floor(index / this.rangeFrames);
        holder = this.holders.get(r) ?? null;
        // Pub::puller: a range's first frame gives it to the next puller in the fixed order that
        // has room for all of it; those without room are passed over.
        for (let step = 1; !holder && step <= pullers.length; step++) {
          const candidate = pullers[(this.lastTaker + step) % pullers.length];
          if (candidate.depth - this.used(candidate) >= this.rangeFrames) {
            holder = candidate;
            this.holders.set(r, holder);
            this.lastTaker = pullers.indexOf(holder);
          } else candidate.passed.add(r);
        }
        if (!holder) {
          this.wait = { index, by: 'every puller' };
          return false;
        }
      }
      this.wait = null;
      this.next++;
      for (const lane of this.lanes) {
        if (lane.kind === 'every' || lane === holder) this.deliver(lane, index);
        else if (lane.kind === 'latest') {
          if (this.used(lane) < lane.depth) this.deliver(lane, index);
          else lane.cells.set(index, { skip: true });
        }
      }
      return true;
    }
    deliver(lane, index) { lane.cells.set(index, { sequence: lane.sent++ }); }
    release(name, n) {
      const lane = this.lane(name);
      lane.credited = Math.min(lane.sent, lane.credited + n);
    }
  }

  const routeColumns = 14;
  const routeLanes = [
    { name: 'Writer', kind: 'every', depth: 4, note: 'every · 4 slots · room reserved at grant' },
    { name: 'Viewer', kind: 'latest', depth: 2, note: 'latest · 2 slots · sent only with room' },
    { name: 'Worker A', kind: 'pull', depth: 2, note: 'pull · 2 slots · range 2' },
    { name: 'Worker B', kind: 'pull', depth: 2, note: 'pull · 2 slots · range 2' }
  ];
  const routeScript = [
    { run: () => {}, caption: 'Four subscriptions to one detector. Each frame is routed when the device publishes it. The slot boxes show how many receive slots each subscription has in use.' },
    {
      run: p => { p.publish(2); p.release('Writer', 2); },
      caption: '#0–#1: the writer and the viewer each receive both. <b>Range 0 goes to worker A</b>. The writer releases its frames promptly.'
    },
    {
      run: p => { p.publish(2); p.release('Writer', 2); p.release('Worker A', 2); },
      caption: '#2–#3: the viewer is still drawing and its 2 slots are in use, so they are <b>skipped</b>: counted, never an error. Range 1 goes to B, next in order.'
    },
    {
      run: p => { p.release('Viewer', 2); p.publish(2); p.release('Writer', 2); },
      caption: 'The viewer released its batch and receives #4–#5 as <b>sequences 2–3</b>. Sequence picks the slot; the record keeps the frame index.'
    },
    {
      run: p => { p.release('Worker A', 2); p.publish(2); p.release('Writer', 2); },
      caption: 'B still holds #2–#3, so it has no room for range 3. B is <b>passed over</b> and A takes the range. Workers that keep up do more of the work.'
    },
    {
      run: p => { p.release('Viewer', 2); p.release('Worker A', 2); p.release('Worker B', 2); p.publish(4); },
      caption: 'The writer falls behind and stops releasing. #8–#11 fill its 4 slots. The viewer gets what it has room for.'
    },
    {
      run: p => p.publish(1),
      caption: '#12: the writer has no room, so there is <b>no grant</b>. <code>acquire()</code> returns nothing until credit arrives; the device waits, buffers or stops. <code>pressure_timeout</code> would evict the writer.'
    },
    {
      run: p => { ['Writer', 'Viewer', 'Worker A', 'Worker B'].forEach(n => p.release(n, 4)); p.publish(2); },
      caption: 'Credit from the writer arrives and grants resume with #12. The viewer never made the device wait: <b>only every and pull apply pressure</b>.'
    }
  ];

  const routeSlide = document.getElementById('delivery-routing');
  if (routeSlide) {
    const grid = document.getElementById('route');
    const caption = document.getElementById('route-caption');
    const cell = () => {
      const element = document.createElement('div');
      element.className = 'route-cell';
      grid.append(element);
      return element;
    };
    const label = html => {
      const element = document.createElement('div');
      element.className = 'route-label';
      element.innerHTML = html;
      grid.append(element);
      return element;
    };
    label('<b>Detector</b><small>frames in publish order</small>');
    const sourceCells = Array.from({ length: routeColumns }, cell);
    const sep = document.createElement('div');
    sep.className = 'route-sep';
    grid.append(sep);
    const laneRows = routeLanes.map(lane => {
      const head = label(`<b>${lane.name}</b><small>${lane.note}</small><span class="route-room">${'<i></i>'.repeat(lane.depth)}</span>`);
      return { lane, room: [...head.querySelectorAll('i')], cells: Array.from({ length: routeColumns }, cell) };
    });
    let previous = new Set();

    stepped(routeSlide, routeScript.length - 1, (step, animate) => {
      const router = new Router(routeLanes, 2);
      for (let i = 0; i <= step; i++) routeScript[i].run(router);
      const seen = new Set();
      const mark = (element, key) => {
        seen.add(key);
        element.classList.toggle('new', animate && !previous.has(key));
      };
      sourceCells.forEach((element, index) => {
        element.className = 'route-cell';
        element.innerHTML = '';
        if (index < router.next) {
          element.classList.add('src');
          element.textContent = `#${index}`;
          mark(element, `src${index}`);
        } else if (router.wait && index === router.wait.index) {
          element.classList.add('src', 'wait');
          element.innerHTML = `#${index}<small>waits</small>`;
          mark(element, `wait${index}`);
        }
      });
      for (const row of laneRows) {
        const lane = router.lane(row.lane.name);
        row.room.forEach((box, i) => box.classList.toggle('used', i < router.used(lane)));
        row.cells.forEach((element, index) => {
          element.className = 'route-cell';
          element.innerHTML = '';
          const got = lane.cells.get(index);
          const key = `${lane.name}${index}`;
          if (got?.skip) {
            element.classList.add('skip');
            element.textContent = 'skip';
            mark(element, key);
          } else if (got) {
            element.classList.add(lane.kind);
            element.innerHTML = `#${index}<small>seq ${got.sequence}</small>`;
            mark(element, key);
          } else if (index < router.next && lane.passed.has(Math.floor(index / 2))) {
            element.classList.add('passed');
            element.textContent = 'passed';
            mark(element, key);
          }
        });
      }
      previous = seen;
      caption.innerHTML = routeScript[step].caption;
    });
  }

  /* ---------------------------------------------------------------- Opaque pull slide */

  // Pullers of an opaque stream. Each session is an append-only byte log: positions count every
  // byte sent to it since it began, and its packed ring holds them modulo the ring's size.
  class PackedRouter {
    constructor(names, { ring, max, range, batch }) {
      Object.assign(this, { ring, max, range, batch });
      this.workers = names.map(name => ({
        name, sent: 0, credited: 0, sentBytes: 0, creditedBytes: 0,
        frames: [], batches: [], assembled: 0, released: new Set(), passed: new Set(), credit: null
      }));
      this.next = 0;
      this.holders = new Map(); // range -> worker
      this.lastTaker = -1;
      this.wait = null;
    }
    worker(name) { return this.workers.find(w => w.name === name); }
    used(w) { return w.sentBytes - w.creditedBytes; }
    // place(): a frame that would cross the ring's end starts at its front.
    place(end, n) { return end % this.ring + n > this.ring ? end + this.ring - (end % this.ring) : end; }
    // ring_room() with no other grant outstanding: the maximum for this frame and for a wrap.
    room(w) { return this.used(w) + 2 * this.max - 1 <= this.ring; }
    publish(lengths) {
      for (const n of lengths) if (!this.grant(n)) return;
    }
    // Pub::grant_pass, Pub::puller and Pub::send_frame for one frame, granted and published at once.
    grant(n) {
      const index = this.next;
      const r = Math.floor(index / this.range);
      let holder = this.holders.get(r) ?? null;
      for (let step = 1; !holder && step <= this.workers.length; step++) {
        const candidate = this.workers[(this.lastTaker + step) % this.workers.length];
        if (this.room(candidate)) {
          holder = candidate;
          this.holders.set(r, holder);
          this.lastTaker = this.workers.indexOf(holder);
        } else candidate.passed.add(r);
      }
      // A taken range stays with its puller: the device waits for that puller's credit.
      if (!holder || !this.room(holder)) {
        this.wait = { index, by: holder?.name ?? 'all' };
        return false;
      }
      this.wait = null;
      this.next++;
      const pos = this.place(holder.sentBytes, n);
      holder.frames.push({ seq: holder.sent++, index, pos, n, skip: pos - holder.sentBytes });
      holder.sentBytes = pos + n;
      this.assemble(holder);
      return true;
    }
    wraps(w, k) { return w.frames[k].pos !== w.frames[k - 1].pos + w.frames[k - 1].n; }
    apart(w, k) {
      return this.wraps(w, k) || Math.floor(w.frames[k].index / this.range) !== Math.floor(w.frames[k - 1].index / this.range);
    }
    // Sub::assemble, with every frame landed as soon as it is sent.
    assemble(w) {
      for (;;) {
        const k = w.assembled;
        let cap = this.batch, n = 0;
        while (n < cap && k + n < w.frames.length && !(n && this.apart(w, k + n)))
          if (++n, (w.frames[k + n - 1].index + 1) % this.range === 0) cap = n;
        if (!n) return;
        const last = w.frames[k + n - 1];
        let why = null;
        if (n === cap) why = n === this.batch ? 'full' : 'range end';
        else if (k + n < w.frames.length) why = this.wraps(w, k + n) ? 'cut at wrap' : 'cut at range';
        else if (last.pos + last.n - w.creditedBytes + 2 * this.max - 1 > this.ring) why = 'ring full';
        if (!why) return; // a partial batch waits for max_wait
        w.batches.push({ id: w.batches.length, first: k, n, why });
        w.assembled += n;
      }
    }
    // The application drops its oldest batches; Sub::credit_pass returns (sequence, bytes).
    release(name, count) {
      const w = this.worker(name);
      w.batches.filter(b => !w.released.has(b.id)).slice(0, count).forEach(b => w.released.add(b.id));
      let c = w.credited;
      for (const b of w.batches) if (b.first === c && w.released.has(b.id)) c += b.n;
      if (c === w.credited) return;
      const f = w.frames[c - 1];
      w.credited = c;
      w.creditedBytes = f.pos + f.n;
      w.credit = [c, w.creditedBytes];
    }
  }

  const packedLengths = [520, 610, 450, 700, 480, 760, 430, 590, 640, 820, 550, 700, 700, 780, 800, 820, 600, 650, 470, 690, 560, 650, 470, 690];
  const packedScript = [
    {
      run: () => {},
      caption: 'Two pull workers share an opaque stream: compressed frames, each with its own length, at most <code>max_payload</code> = 1024 KiB. Each worker has a 6144 KiB packed ring.'
    },
    {
      run: p => p.publish(4),
      caption: 'Range 0 goes to A. The publisher <b>places</b> each frame right after the last one it sent to A, and puts the position in the Frame header: 0, 520, 1130, 1580.'
    },
    {
      run: p => p.publish(4),
      caption: 'Range 1 goes to B, next in the fixed order. B\'s log starts at 0. <b>Each session is its own log</b>, so B\'s positions and sequences have no gaps for A\'s frames.'
    },
    {
      run: p => { p.release('A', 2); p.publish(4); },
      caption: 'A releases its batches. Credit carries <b>(sequence 4, 2280 KiB)</b>, so the publisher frees bytes, not slots. Range 2 goes to A and continues A\'s log at 2280.'
    },
    {
      run: p => p.publish(4),
      caption: 'B takes range 3 while still holding range 1: 4540 KiB in use. A grant needs room for a maximum frame and a wrap, and 4540 + 24540 + 2 × 1024 &gt; 6144nbsp;×4540 + 2 × 1024 &gt; 6144nbsp;1024 4540 + 2 × 1024 &gt; 6144gt; 6144. <b>#15 is in B\'s range, so the device waits.</b> No frame can follow, so [#14] is delivered now.'
    },
    {
      run: p => { p.release('B', 1); p.publish(1); },
      caption: 'B releases [#4 #5]: Credit (2, 1240 KiB). That leaves room for #15, which lands at 4540. It is the last frame of range 3, so it is delivered at once.'
    },
    {
      run: p => { p.release('A', 1); p.publish(4); },
      caption: 'Range 4 goes to A. #17 would cross the ring\'s end, so it goes to position 6144, offset 0, and 554 KiB are skipped. <b>A batch is one run of bytes</b>, so [#16] is cut at the wrap.'
    },
    {
      run: p => { p.release('A', 1); p.publish(2); },
      caption: 'Range 5 is B\'s turn, but 4120 KiB in use leaves B no room: it is <b>passed over</b> and A takes it. #20 directly follows #19 in A\'s log, but <b>no batch spans two ranges</b>.'
    }
  ];

  const packedSlide = document.getElementById('opaque-routing');
  if (packedSlide) {
    const root = document.getElementById('packed');
    const caption = document.getElementById('packed-caption');
    const make = (className, parent = root, html = '') => {
      const element = document.createElement('div');
      element.className = className;
      element.innerHTML = html;
      parent.append(element);
      return element;
    };
    const config = { ring: 6144, max: 1024, range: 4, batch: 2 };
    const pct = bytes => `${(100 * bytes) / config.ring}%`;

    make('pk-label', root, '<b>Detector</b><small>publish order · length in KiB</small>');
    const src = make('pk-src');
    const chips = packedLengths.map(() => make('pk-chip', src));
    make('pk-label');
    const bandRow = make('pk-bands');
    const bands = Array.from({ length: Math.ceil(packedLengths.length / config.range) }, (_, r) =>
      make(`pk-band${(r + 1) * config.range > packedLengths.length ? ' last' : ''}`, bandRow));
    make('pk-sep');
    const panels = ['A', 'B'].map(name => {
      const label = make('pk-label', root, `<b>Worker ${name}</b><small>pull · 6144 KiB packed ring</small>`);
      const use = make('pk-use', label);
      const body = make('pk-worker');
      const ring = make('pk-ring', body);
      const batches = make('pk-batches', body);
      const log = make('pk-log', body);
      return { name, use, ring, batches, log };
    });
    let previous = new Set();

    stepped(packedSlide, packedScript.length - 1, (step, animate) => {
      const p = new PackedRouter(['A', 'B'], config);
      let published = 0;
      for (let i = 0; i <= step; i++) packedScript[i].run({
        publish: k => { p.publish(packedLengths.slice(published, published + k)); published = p.next; },
        release: (name, count) => p.release(name, count)
      });
      const seen = new Set();
      const mark = (element, key) => {
        seen.add(key);
        element.classList.toggle('new', animate && !previous.has(key));
      };

      chips.forEach((chip, index) => {
        const holder = p.holders.get(Math.floor(index / config.range));
        chip.className = 'pk-chip';
        if (index < p.next) {
          chip.classList.add(holder.name);
          chip.innerHTML = `#${index}<small>${packedLengths[index]}</small>`;
        } else if (p.wait?.index === index) {
          chip.classList.add('wait');
          chip.innerHTML = `#${index}<small>waits</small>`;
        } else chip.innerHTML = `#${index}`;
        if (index < p.next) mark(chip, `chip${index}`);
      });
      bands.forEach((band, r) => {
        const holder = p.holders.get(r);
        const passed = p.workers.filter(w => w.passed.has(r)).map(w => w.name);
        band.className = `pk-band${band.classList.contains('last') ? ' last' : ''}${holder ? ` ${holder.name}` : ''}`;
        band.innerHTML = `range ${r}${holder ? ` → ${holder.name}` : ''}${passed.length ? ` <span class="passed">· ${passed.join(', ')} passed</span>` : ''}`;
      });

      for (const panel of panels) {
        const w = p.worker(panel.name);
        const used = p.used(w);
        panel.use.className = `pk-use${p.room(w) ? '' : ' full'}`;
        panel.use.textContent = `${used} KiB in use · ${p.room(w) ? 'room' : 'no room'}`;

        panel.ring.innerHTML = '';
        for (const f of w.frames.slice(w.credited)) {
          if (f.skip) {
            const skip = make('pk-skip', panel.ring, f.skip > 300 ? `skip ${f.skip}` : '');
            skip.style.left = pct((f.pos - f.skip) % config.ring);
            skip.style.width = pct(f.skip);
          }
          const range = Math.floor(f.index / config.range);
          const block = make(`pk-frame ${w.name}${range % 2 ? ' odd' : ''}`, panel.ring, `#${f.index}<small>seq ${f.seq}</small>`);
          block.style.left = pct(f.pos % config.ring);
          block.style.width = pct(f.n);
          mark(block, `${w.name}${f.index}`);
        }
        const marker = (className, bytes, text) => {
          const element = make(`pk-mark ${className}`, panel.ring, `<span>${text}</span>`);
          element.style.left = pct(bytes % config.ring);
        };
        if (w.sent) {
          marker('freed', w.creditedBytes, `freed ${w.creditedBytes}`);
          marker('end', w.sentBytes, `end ${w.sentBytes}`);
        }

        panel.batches.innerHTML = '';
        for (const b of w.batches) {
          if (w.released.has(b.id)) continue;
          const first = w.frames[b.first], last = w.frames[b.first + b.n - 1];
          const bracket = make(`pk-batch${b.why === 'full' ? '' : ' cut'}`, panel.batches, `<span>${b.why === 'full' ? 'batch' : b.why}</span>`);
          bracket.style.left = pct(first.pos % config.ring);
          bracket.style.width = pct(last.pos + last.n - first.pos);
        }

        const newest = w.frames[w.frames.length - 1];
        const header = newest
          ? `Last header: <b>#${newest.index}</b> seq ${newest.seq}, position ${newest.pos}${newest.pos >= config.ring ? ` (offset ${newest.pos % config.ring})` : ''}`
          : 'No frames yet';
        const credit = w.credit ? ` · <span class="credit">Credit (${w.credit[0]}, ${w.credit[1]} KiB)</span>` : '';
        panel.log.innerHTML = header + credit;
      }
      previous = seen;
      caption.innerHTML = packedScript[step].caption;
    });
  }

  /* ---------------------------------------------------------------- Journey slide */

  const journeySlide = document.getElementById('frame-journey');
  if (journeySlide) {
    const root = document.getElementById('journey');
    const makeRing = (name, count) => {
      const ring = root.querySelector(`[data-ring="${name}"]`);
      ring.innerHTML = Array.from({ length: count }, (_, k) =>
        `<div class="j-slot"><span class="num">${k}</span><span class="rec"></span></div>`).join('');
      return [...ring.children];
    };
    const source = makeRing('src', 6);
    const writer = makeRing('writer', 8);
    const viewer = makeRing('viewer', 4);
    const chip = name => root.querySelector(`[data-chip="${name}"]`);
    const meta = name => root.querySelector(`[data-meta="${name}"]`);
    const steps = [...document.querySelectorAll('#journey-steps span')];
    const caption = document.getElementById('journey-caption');
    const fill = (slot, state, number, record, tag = '') => {
      slot.className = `j-slot ${state}`;
      slot.children[0].textContent = number;
      slot.children[1].textContent = record;
      slot.querySelector('.j-slot-tag')?.remove();
      if (tag) slot.insertAdjacentHTML('beforeend', `<span class="j-slot-tag">${tag}</span>`);
    };
    // Earlier frames already in the receive rings make the sequence and slot arithmetic visible.
    const background = () => {
      source.forEach((slot, k) => fill(slot, '', k, ''));
      writer.forEach((slot, k) => fill(slot, '', k, ''));
      viewer.forEach((slot, k) => fill(slot, '', k, ''));
      fill(writer[0], 'landed', '#40', 's40');
      fill(writer[1], 'landed', '#41', 's41');
      fill(viewer[0], 'landed', '#37', 's16');
    };
    const journey = [
      {
        device: '<b>acquire(deadline)</b> waits for a grant',
        loop: '<b>Loop thread:</b> writer has room: sent − credited &lt; 8 → grant',
        source: ['granted', '2', '', 'granted'],
        caption: '<b>Grant.</b> The loop grants a free source slot only if each session with every delivery has room for one more frame, and reserves that room now. No grant, no slot: that is pressure.'
      },
      {
        device: '<b>Fills</b> <code>slot->payload()</code> and <code>slot->fields()</code>',
        loop: '<b>Loop thread:</b> waiting for the slot to be published',
        source: ['filled', 'pixels', 'fields', 'held by device'],
        caption: '<b>Fill.</b> <code>acquire()</code> returns the slot. The device writes pixels and fields straight into source memory, registered with UCX once at setup.'
      },
      {
        device: '<b>publish(t_ns)</b> hands the slot back',
        loop: '<b>Loop thread:</b> stamps index 42 and the timestamp; picks writer and viewer',
        source: ['filled stamped', 'pixels', '#42', 'posted'],
        caption: '<b>Route.</b> Slots are routed in grant order. The loop stamps the frame index and timestamp into the record, then decides for each session whether this frame goes to it.'
      },
      {
        device: 'Already acquiring the next slot',
        loop: '<b>Loop thread:</b> 2 sends in flight from slot 2',
        source: ['filled stamped sending', 'pixels', '#42', '2 sends'],
        caption: '<b>Send.</b> One UCX message per session, both read from the same source slot. Small payloads travel with the header (eager). Large or GPU payloads follow by rendezvous, straight into the receive slot.',
        send: true
      },
      {
        device: 'Already acquiring the next slot',
        loop: '<b>Loop thread:</b> waiting for both sends to complete',
        source: ['filled stamped sending', 'pixels', '#42', '2 sends'],
        writer: true,
        caption: '<b>Land.</b> Each session counts its own <b>sequence</b>, and it picks the slot. Writer: 42 mod 8 = slot 2. The viewer skipped frames: sequence 17 mod 4 = slot 1. The record keeps index 42.'
      },
      {
        device: 'Already acquiring the next slot',
        loop: '<b>Loop thread:</b> slot 2 is free to grant again',
        source: ['', '2', '', 'free'],
        writer: true,
        caption: '<b>Free.</b> Once both sends complete, the source slot can be granted again. The receive slots stay in use until each application releases them: next, batches and credit.'
      }
    ];
    stepped(journeySlide, journey.length - 1, (step, animate) => {
      const state = journey[step];
      clearTokens(root);
      background();
      chip('device').innerHTML = state.device;
      chip('loop').innerHTML = state.loop;
      fill(source[2], ...state.source.slice(0, 3), state.source[3]);
      if (state.writer) {
        fill(writer[2], 'landed', '#42', 's42', 'seq 42');
        fill(viewer[1], 'landed', '#42', 's17', 'seq 17');
      }
      meta('writer').innerHTML = state.writer ? 'sequence 42 → slot <b>42 mod 8 = 2</b>' : 'joined before the start: sequence = frame index';
      meta('viewer').innerHTML = state.writer ? 'sequence 17 → slot <b>17 mod 4 = 1</b>' : 'joined late and skips: sequence ≠ frame index';
      steps.forEach((element, i) => {
        element.classList.toggle('on', i === step);
        element.classList.toggle('done', i < step);
      });
      caption.innerHTML = state.caption;
      if (animate && state.send) {
        fly(root, 'seq 42 · #42', source[2], writer[2], 'j-header');
        fly(root, 'seq 17 · #42', source[2], viewer[1], 'j-header', 150);
      }
    });
  }

  /* ---------------------------------------------------------------- Ring sizing slide */

  const sizingSlide = document.getElementById('ring-sizing');
  if (sizingSlide) {
    const KiB = 1024, MiB = 1024 * KiB;
    // plan_subscription: per slot a frame, a record (16 bytes and 8 of fields), a UCX request and
    // bitmaps (about 0.4 KiB); fixed tables of 48 KiB, the region charge of 64 KiB and 3 requests.
    const REQUEST = 320, RECORD = 24;
    const FIXED = 48 * KiB + 64 * KiB + 3 * REQUEST;
    const EXTRA = RECORD + REQUEST + 64 + 12;
    const frames = [
      { key: '0.5', label: '512²', bytes: 512 * 512 * 2, text: '512 × 512 u16 = 0.5 MiB' },
      { key: '2', label: '1024²', bytes: 2 * MiB, text: '1024 × 1024 u16 = 2 MiB' },
      { key: '8', label: '2048²', bytes: 8 * MiB, text: '2048 × 2048 u16 = 8 MiB' }
    ];
    const budgets = [16, 20, 64, 256];
    const batches = [1, 2, 4, 8];
    const choice = { frame: frames[2], budget: 64, batch: 2 };
    const mib = bytes => {
      const value = bytes / MiB;
      return `${Number.isInteger(value) ? value : value.toFixed(1)} MiB`;
    };
    const plan = () => {
      const budget = choice.budget * MiB;
      const per = choice.frame.bytes + EXTRA;
      const fits = budget > FIXED ? Math.floor((budget - FIXED) / per) : 0;
      const capped = Math.min(fits, 65536);
      const depth = capped - (capped % choice.batch);
      return { per, fits, depth, ok: depth >= 2 * choice.batch, need: FIXED + 2 * choice.batch * per };
    };
    const ring = document.getElementById('sizing-ring');
    const records = document.getElementById('sizing-records');
    const math = document.getElementById('sizing-math');
    const field = name => sizingSlide.querySelector(`[data-sz="${name}"]`);
    const draw = () => {
      const p = plan();
      field('budget').textContent = `${choice.budget}MiB`;
      field('batch').textContent = choice.batch;
      field('frame').textContent = choice.frame.text;
      for (const group of sizingSlide.querySelectorAll('[data-choice]'))
        for (const button of group.children) button.setAttribute('aria-pressed', button.dataset.value === String(choice[group.dataset.choice].key ?? choice[group.dataset.choice]));
      if (!p.ok) {
        ring.innerHTML = `<div class="sizing-refused">ValueError: budget ${choice.budget} MiB holds ${p.fits} frames of ${mib(choice.frame.bytes)}; two batches of ${choice.batch} need ${mib(p.need)}</div>`;
        records.innerHTML = '';
      } else {
        const shown = Math.min(p.depth, 24 - (24 % choice.batch || 0));
        const width = Math.max(18, Math.min(64, Math.floor((780 - (shown / choice.batch) * 18) / shown) - 4));
        let html = '';
        for (let g = 0; g < shown / choice.batch; g++) {
          const first = g * choice.batch;
          html += `<div class="sizing-group" data-label="${choice.batch > 1 ? `${first}–${first + choice.batch - 1}` : first}" style="--w:${width}px">`;
          for (let k = first; k < first + choice.batch; k++) html += `<div class="sizing-slot">${width >= 30 ? k : ''}</div>`;
          html += '</div>';
        }
        if (shown < p.depth) html += `<span class="sizing-more">… ${p.depth} slots</span>`;
        ring.innerHTML = html;
        records.innerHTML = Array.from({ length: shown }, () => `<span style="--w:${width}px"></span>`).join('') + '<em>records</em>';
      }
      const lines = [
        `<p>1 · Fits: ⌊(${choice.budget} MiB − 112 KiB) ÷ (${mib(choice.frame.bytes)} + 0.4 KiB)⌋ = <b>${p.fits}</b></p>`,
        `<p>2 · Whole batches of ${choice.batch}: <b>${p.depth} slots</b>${p.depth !== p.fits ? ` (${p.fits - p.depth} left unused)` : ''}</p>`,
        `<p>3 · At least two batches, ${2 * choice.batch} slots: <b>${p.ok ? 'yes' : 'no, refused'}</b></p>`
      ];
      if (p.ok)
        lines.push(`<p>Payload ${p.depth} × ${mib(choice.frame.bytes)} = <b>${mib(p.depth * choice.frame.bytes)}</b> in one region registered with UCX. Records ${p.depth} × 24 B on the host.</p>`);
      math.innerHTML = lines.join('');
    };
    const options = { frame: frames, budget: budgets, batch: batches };
    for (const group of sizingSlide.querySelectorAll('[data-choice]')) {
      const name = group.dataset.choice;
      for (const option of options[name]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.value = String(option.key ?? option);
        button.textContent = option.label ?? (name === 'budget' ? `${option} MiB` : option);
        button.addEventListener('click', () => {
          choice[name] = option;
          draw();
        });
        group.append(button);
      }
    }
    draw();
  }
})();
