(() => {
  const contact = document.getElementById('contact');
  const track = contact?.querySelector('.contact-cat-track');
  const canvas = track?.querySelector('canvas');
  const feedButton = contact?.querySelector('.cat-feed-button');
  const status = document.getElementById('cat-feed-status');
  if (!canvas || !feedButton) return;

  const context = canvas.getContext('2d');
  if (!context) return;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const sprites = new Image();
  const cellSize = 256;
  const walkingSpeed = 42;
  const strideLength = 40;
  const hopDuration = .48;
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  let width = 0;
  let height = 0;
  let catSize = 128;
  let visible = false;
  let loaded = false;
  let frameRequest = 0;
  let previousTime = 0;
  const cat = {
    x: 12, direction: 1, state: 'idle', elapsed: 0,
    distance: 0, food: null, hop: null
  };

  function changeState(state) {
    cat.state = state;
    cat.elapsed = 0;
    track.dataset.catState = state;
  }

  function approachTarget() {
    const noseOffset = cat.direction === 1 ? .92 : .08;
    return clamp(cat.food.x - catSize * noseOffset, 0, width - catSize);
  }

  function beginHop() {
    const target = approachTarget();
    const distance = target - cat.x;
    const hopsRemaining = Math.max(1, Math.ceil(Math.abs(distance) / 96));
    cat.hop = {
      start: cat.x,
      end: cat.x + distance / hopsRemaining,
      height: clamp(Math.abs(distance) / hopsRemaining * .4, 14, 38)
    };
    changeState('bound');
  }

  function update(seconds) {
    cat.elapsed += seconds;
    if (cat.food) cat.food.age += seconds;

    switch (cat.state) {
      case 'idle':
        if (!reducedMotion.matches && cat.elapsed > 1.2) changeState('walk');
        break;
      case 'walk': {
        const next = clamp(cat.x + cat.direction * walkingSpeed * seconds, 0, width - catSize);
        cat.distance += Math.abs(next - cat.x);
        cat.x = next;
        if (cat.x <= 0 || cat.x >= width - catSize) {
          cat.direction *= -1;
          changeState('idle');
        }
        break;
      }
      case 'alert':
        if (cat.elapsed >= .3) beginHop();
        break;
      case 'bound': {
        const progress = clamp(cat.elapsed / hopDuration, 0, 1);
        const flight = clamp((progress - .12) / .72, 0, 1);
        // Paws stay planted during the crouch and landing portions.
        const advance = flight * flight * (3 - 2 * flight);
        cat.x = cat.hop.start + (cat.hop.end - cat.hop.start) * advance;
        if (progress >= 1) {
          cat.x = cat.hop.end;
          if (Math.abs(approachTarget() - cat.x) > 1) beginHop();
          else changeState('eat');
        }
        break;
      }
      case 'eat':
        if (cat.elapsed >= 1.6) {
          cat.food = null;
          feedButton.removeAttribute('aria-disabled');
          status.textContent = document.documentElement.lang === 'en'
            ? 'The cat ate the food.' : '小猫吃完了。';
          changeState('content');
        }
        break;
      case 'content':
        if (cat.elapsed >= .65) changeState('idle');
        break;
    }
  }

  function draw() {
    context.clearRect(0, 0, width, height);
    const floor = height - 14;
    let sprite = 16 + Math.floor(cat.elapsed * 4) % 4;
    let jump = 0;
    let tilt = 0;
    let squash = 1;

    if (!reducedMotion.matches) {
      if (cat.state === 'walk') {
        // Gait advances with ground distance, including after pauses.
        sprite = Math.floor(cat.distance / strideLength * 8) % 8;
      } else if (cat.state === 'bound') {
        const progress = clamp(cat.elapsed / hopDuration, 0, 1);
        const flight = clamp((progress - .12) / .72, 0, 1);
        sprite = 8 + Math.min(7, Math.floor(progress * 8));
        jump = Math.sin(flight * Math.PI) * cat.hop.height;
        tilt = Math.sin(flight * Math.PI * 2) * -.06;
        squash = progress < .12 ? .92 : progress > .84 ? .94 : 1;
      } else if (cat.state === 'eat') {
        sprite = 20 + Math.floor(cat.elapsed * 8) % 4;
      } else if (cat.state === 'alert') {
        sprite = 16 + Math.min(3, Math.floor(cat.elapsed * 12));
        jump = Math.sin(cat.elapsed / .3 * Math.PI) * 3;
      }
    } else {
      sprite = cat.state === 'eat' ? 20 : 16;
    }

    context.save();
    context.globalAlpha = .12 * (1 - jump / 60);
    context.fillStyle = '#514333';
    context.beginPath();
    context.ellipse(cat.x + catSize / 2, floor + 1, catSize * .32 * (1 - jump / 100), 3, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();

    if (cat.food) {
      const drop = reducedMotion.matches ? 1 : clamp(cat.food.age / .48, 0, 1);
      const foodY = floor - (1 - drop * drop) * 72;
      const eaten = cat.state === 'eat' ? Math.floor(cat.elapsed / .34) : 0;
      for (let pellet = eaten; pellet < 5; pellet++) {
        context.save();
        context.translate(cat.food.x + (pellet - 2) * 4.5, foodY - pellet % 2 * 2);
        context.rotate(pellet * .6);
        context.fillStyle = pellet % 2 ? '#a66b36' : '#be8850';
        context.beginPath();
        context.ellipse(0, 0, 2.8, 2, 0, 0, Math.PI * 2);
        context.fill();
        context.restore();
      }
    }

    context.save();
    context.translate(cat.x + catSize / 2, floor - jump);
    context.scale(cat.direction, squash);
    context.rotate(tilt);
    context.drawImage(sprites, sprite % 8 * cellSize, Math.floor(sprite / 8) * cellSize,
      cellSize, cellSize, -catSize / 2, -catSize * 238 / 256, catSize, catSize);
    context.restore();
  }

  function animate(time) {
    frameRequest = 0;
    let seconds = previousTime ? Math.min((time - previousTime) / 1000, .5) : 0;
    previousTime = time;
    // Keep movement and state timing consistent when rendering slows down.
    while (seconds > 0) {
      const step = Math.min(seconds, 1 / 60);
      update(step);
      seconds -= step;
    }
    draw();
    schedule();
  }

  function schedule() {
    if (frameRequest || !loaded || !visible || document.hidden) return;
    if (reducedMotion.matches && !cat.food) return;
    frameRequest = requestAnimationFrame(animate);
  }

  function resize() {
    const oldTravel = Math.max(1, width - catSize);
    const position = width ? cat.x / oldTravel : .08;
    const oldWidth = width;
    width = track.clientWidth;
    height = track.clientHeight;
    catSize = width < 450 ? 112 : 128;
    const travel = Math.max(0, width - catSize);
    cat.x = clamp(position * travel, 0, travel);
    if (cat.food && oldWidth) cat.food.x = clamp(cat.food.x / oldWidth * width, 18, width - 18);
    if (cat.hop) {
      cat.hop.start = clamp(cat.hop.start / oldTravel * travel, 0, travel);
      cat.hop.end = clamp(cat.hop.end / oldTravel * travel, 0, travel);
    }
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (loaded) draw();
  }

  function feed(clientX) {
    if (!loaded || cat.food || width <= catSize) return;
    const box = track.getBoundingClientRect();
    const x = clamp(clientX - box.left, 18, width - 18);
    cat.direction = x >= cat.x + catSize / 2 ? 1 : -1;
    if (x < catSize * .92) cat.direction = -1;
    if (x > width - catSize * .92) cat.direction = 1;
    cat.food = { x, age: 0 };
    status.textContent = '';
    feedButton.setAttribute('aria-disabled', 'true');
    if (reducedMotion.matches) {
      cat.x = approachTarget();
      changeState('eat');
    } else changeState('alert');
    previousTime = 0;
    draw();
    schedule();
  }

  feedButton.addEventListener('click', () => {
    const box = track.getBoundingClientRect();
    // Choose a place away from the cat so the button also invites a playful hop.
    feed(box.left + width * (cat.x < width / 2 ? .78 : .22));
  });
  contact.addEventListener('click', event => {
    if (event.target.closest('a, button') || window.getSelection()?.toString()) return;
    feed(event.clientX);
  });
  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(frameRequest);
    frameRequest = previousTime = 0;
    schedule();
  });
  reducedMotion.addEventListener('change', () => {
    if (cat.food) {
      cat.x = approachTarget();
      changeState('eat');
    } else changeState('idle');
    draw();
    schedule();
  });
  new ResizeObserver(resize).observe(track);
  new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    if (!visible) {
      cancelAnimationFrame(frameRequest);
      frameRequest = previousTime = 0;
    }
    if (!sprites.src && visible) sprites.src = 'assets/contact-cat-sprites-20261203.webp';
    schedule();
  }, { rootMargin: '250px' }).observe(contact);
  sprites.onload = () => {
    loaded = true;
    feedButton.hidden = false;
    contact.classList.add('cat-feed-enabled');
    resize();
    schedule();
  };
})();
