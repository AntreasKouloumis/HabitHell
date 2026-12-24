// The voice: half a coach in your corner who dares you to get up, half jokes at your expense, about excuses, laziness and wasted time.
// The order here is the order on the Quotes page: lines for any day first, then the ones for each kind of habit.
// `when` limits a line to days where a matching task is still open.
(function (root) {
  const DRIVE = [
    { text: 'Let me tell you something you already know. You are stalling.' },
    { text: 'Are you afraid of a little test?' },
    { text: 'Are you letting a task intimidate you? A task?' },
    { text: 'Is this really how we are going out?' },
    { text: 'Too complex? Too uncertain? Break it into pieces. Figuratively and literally.' },
    { text: 'If not you, who?' },
    { text: 'If not you, who is gonna do it?' },
    { text: 'Who is better equipped for this than you?' },
    { text: 'You are not tired. You are negotiating.' },
    { text: 'Nobody is coming to help. They have met you.' },
    { text: 'You got knocked out by a chore. Get up.' },
    { text: 'You say you want it. Your screen time disagrees.' },
    { text: 'It is a task. It has no fists. Stop flinching.' },
    { text: 'You survived puberty. You can survive this list.' },
    { text: 'The list is not scared of you. Fix that.' },
    { text: 'You want to be great, but not before lunch?' },
    { text: 'Say it out loud: a checkbox beat me today.' },
    { text: 'Life hits hard. This is a chore.' },
    { text: 'What is the plan? Hide until midnight?' },
    { text: 'Not feeling ready? Nobody asked.' },
    { text: 'Five hours of dread for a five minute job.' },
    { text: 'Who told you to stop? The bell has not rung.' },
    { text: 'You are losing to something that cannot move.' },
    { text: 'Midnight does not care about your mood.' },
    { text: 'You are still in this. Somehow.' },
    { text: 'You talk like a killer. You live like a pillow.' },
    { text: 'You came this far to lose to a couch?' },
    { text: 'Look at you. Reading. Still not moving.' },
    { text: 'You quit so often you are good at it.' },
    { text: 'You would fire yourself.' },
    { text: 'Your chair knows you better than your friends.' },
    { text: 'Your to-do list belongs in a museum.' },
    { text: 'Evolution took millions of years. For this?' },
    { text: 'Your ancestors outran lions. You lost to a notification.' },
    { text: 'You were the fastest sperm. What happened?' },
    { text: 'You peaked at getting out of bed. Barely.' },
    { text: 'You have two speeds: later and never.' },
    { text: 'You are one nap away from furniture.' },
    { text: 'Your guardian angel is drinking again.' },
    { text: 'You call it resting. Resting from what?' },
    { text: 'You think like a genius and move like a potato.' },
    { text: 'Even your excuses are lazy.' },
    { text: 'Five year plan. Five second attention span.' },
    { text: 'Your best muscle is your thumb.' },
    { text: 'Ten minutes of work and you talk like a war hero.' },
    { text: 'Pick up something heavier than your phone.', when: /gym|train|lift|workout/i },
    { text: 'The only thing you lift is the fridge door.', when: /gym|train|lift|workout/i },
    { text: 'The bar is on the floor. Literally. Pick it up.', when: /gym|train|lift|workout/i },
    { text: 'Your warm-up is in its third year.', when: /gym|train|lift|workout/i },
    { text: 'Ten steps to the fridge. 9,990 to go.', when: /steps|walk|running|cardio/i },
    { text: 'Get outside. You are growing roots.', when: /steps|walk|running|cardio/i },
    { text: 'One foot, then the other. Babies manage.', when: /steps|walk|running|cardio/i },
    { text: 'You cannot even beat a blanket?', when: /make bed/i },
    { text: 'Your bed looks like it lost a fight.', when: /make bed/i },
    { text: 'Brush them or drink soup forever.', when: /teeth/i },
    { text: 'Your breath is making the mirror cry.', when: /teeth/i },
    { text: 'Put the phone down. The internet stays stupid without you.', when: /winddown|sleep|phone/i },
    { text: 'Go to bed. You were barely awake anyway.', when: /winddown|sleep|phone/i },
    { text: 'The delivery guy knows your birthday.', when: /cook|fruit|food|breakfast|meal/i },
    { text: 'Your last vegetable was a potato chip.', when: /cook|fruit|food|breakfast|meal/i },
    { text: 'Feed your muscles. Both of them.', when: /protein|creatine/i },
    { text: 'Powder. Water. Shake. Need a tutor?', when: /protein|creatine/i },
    { text: 'You live like a raccoon with a lease.', when: /dishes|laundry|ironing|clean|tidy|wipe/i },
    { text: 'Your mess is old enough to vote.', when: /dishes|laundry|ironing|clean|tidy|wipe/i },
    { text: 'Beaten by housework. It did not even fight back.', when: /dishes|laundry|ironing|clean|tidy|wipe/i },
    { text: 'Take the trash out. People think you are dating.', when: /trash/i },
  ];
  const WIN = [
    'So you do function. Again.',
    'About damn time. Glaciers overtook you.',
    'See? You lied about being tired.',
    'Look who can do the bare minimum. Next.',
    'It bled. Get the next one.',
    'You got up. Now stay up.',
    'The couch is crying. Good.',
    'Who was that? Do it again.',
    'Do not smile yet. You can still ruin this.',
    'Scientists are baffled. You moved.',
    'Not completely useless. Noted.',
    'Hell is annoyed. It had your room ready.',
    'You want a medal? Finish the list first.',
    'Careful. People will start expecting things.',
  ];
  // Shows from 24 to 26 December, in place of about every fourth quote. It is not on the Quotes page.
  const XMAS = 'Merry Christmas. Santa saw your list. He laughed.';
  const isXmas = (at) => { const d = new Date(at); return d.getMonth() === 11 && d.getDate() >= 24 && d.getDate() <= 26; };
  // The lines as the settings edit them. `when` turns into plain words, so an edited line keeps its condition.
  const fresh = () => ({ drive: DRIVE.map((l) => (l.when ? { text: l.text, when: l.when.source.split('|') } : { text: l.text })), win: WIN.map((text) => ({ text })) });
  const OWN = fresh();
  // Quotes someone edited, or the ones that come with the app
  const listOf = (quotes, kind) => (quotes && quotes[kind]) || OWN[kind];
  const fits = (l, names) => !l.when || names.some((n) => l.when.some((w) => n.toLowerCase().includes(w)));

  // Shuffled bags: every line shows once before any line repeats.
  const bags = new WeakMap();
  function draw(list, ok) {
    let bag = bags.get(list) || [];
    let i = bag.findIndex(ok);
    if (i < 0) {
      bag = list.slice();
      for (let n = bag.length - 1; n > 0; n--) { const j = Math.floor(Math.random() * (n + 1)); [bag[n], bag[j]] = [bag[j], bag[n]]; }
      i = bag.findIndex(ok);
    }
    const [line] = bag.splice(i, 1);
    bags.set(list, bag);
    return line;
  }
  root.Words = {
    DRIVE, WIN, XMAS, MAX: 125, fresh,
    lines: (quotes) => listOf(quotes, 'drive'),
    // Both return nothing when every line was removed.
    drive(openNames, quotes, at) {
      const list = listOf(quotes, 'drive'), ok = (l) => fits(l, openNames);
      if (!list.some(ok)) return '';
      return isXmas(at) && Math.random() < .25 ? XMAS : draw(list, ok).text;
    },
    win(quotes) {
      const list = listOf(quotes, 'win');
      return list.length ? draw(list, () => true).text : '';
    },
  };
})(globalThis);
