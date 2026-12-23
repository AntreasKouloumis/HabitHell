// The voice. Every line is a joke at your expense, about excuses, laziness and wasted time.
// The order here is the order on the Quotes page: lines for any day first, then the ones for each kind of habit.
// `when` limits a line to days where a matching task is still open.
(function (root) {
  const DRIVE = [
    { text: 'You talk like a killer and live like a pillow.' },
    { text: 'You came this far to lose to a couch?' },
    { text: 'Look at you. Reading. Still not moving.' },
    { text: 'You quit so often you are good at it.' },
    { text: 'You would fire yourself.' },
    { text: 'The couch has filed for a restraining order.' },
    { text: 'Your potential called. It asked for someone else.' },
    { text: 'Houseplants do more. And they make oxygen.' },
    { text: 'A sloth just called you unmotivated.' },
    { text: 'You have the drive of a parked car.' },
    { text: 'Your chair knows you better than your friends do.' },
    { text: 'Even your shadow is tired of waiting.' },
    { text: 'You are the "before" picture. Every single year.' },
    { text: 'Your comfort zone has a dent shaped like your ass.' },
    { text: 'Snails are overtaking you. They are laughing.' },
    { text: 'You have the work ethic of a wet sock.' },
    { text: 'Your to-do list is now a historical document.' },
    { text: 'If excuses burned calories, you would be invisible.' },
    { text: 'You bring the energy of a dead battery.' },
    { text: 'Evolution took millions of years. For this?' },
    { text: 'Your ancestors outran lions. You lost to a notification.' },
    { text: 'You were the fastest sperm. What happened?' },
    { text: 'Your alarm clock has given up on you too.' },
    { text: 'You peaked at getting out of bed. Barely.' },
    { text: 'Your phone is at 4%. Still more energy than you.' },
    { text: 'A goldfish would have remembered to do this by now.' },
    { text: 'You have two speeds: later and never.' },
    { text: 'Your inner beast is a hamster. It is napping.' },
    { text: 'Netflix asked if you are still there. Good question.' },
    { text: 'You are one nap away from being furniture.' },
    { text: 'Your future self wants a refund.' },
    { text: 'You put the "pro" in procrastinate. Nothing else.' },
    { text: 'Dust settles on things that do not move. Check your shoulders.' },
    { text: 'Congratulations. You have been outworked by a toaster.' },
    { text: 'Your guardian angel is drinking again.' },
    { text: 'You call it resting. Resting from what?' },
    { text: 'You overthink like a genius and act like a potato.' },
    { text: 'Potatoes at least turn into something.' },
    { text: 'Even your excuses are lazy. Write better ones.' },
    { text: 'You have a five year plan and a five minute attention span.' },
    { text: 'Rome was not built in a day. You were not even hired.' },
    { text: 'Your best muscle is your scrolling thumb.' },
    { text: 'Some people rise and shine. You leak and complain.' },
    { text: 'Ten minutes of work and you act like a war veteran. Start.' },
    { text: 'Pick up something heavier than your phone.', when: /gym|train|lift|workout/i },
    { text: 'The only thing you lift is the fridge door.', when: /gym|train|lift|workout/i },
    { text: 'Your gym thinks you died. It still takes your money.', when: /gym|train|lift|workout/i },
    { text: 'Your warm-up has lasted three years. Go lift.', when: /gym|train|lift|workout/i },
    { text: 'Ten thousand steps. You have done ten to the fridge.', when: /steps|walk|running|cardio/i },
    { text: 'Get outside. You are growing roots.', when: /steps|walk|running|cardio/i },
    { text: 'Your shoes think they are decoration.', when: /steps|walk|running|cardio/i },
    { text: 'You cannot even beat a blanket?', when: /make bed/i },
    { text: 'Your bed looks like a raccoon lost a fight in it.', when: /make bed/i },
    { text: 'Brush them or lose them. Your call, genius.', when: /teeth/i },
    { text: 'Your breath just made the mirror fog up in self-defense.', when: /teeth/i },
    { text: 'Put the phone down. The internet will stay stupid without you.', when: /winddown|sleep|phone/i },
    { text: 'Go to bed. Tomorrow you is already a disaster.', when: /winddown|sleep|phone/i },
    { text: 'The delivery guy knows your name. Cook something.', when: /cook|fruit|food|breakfast|meal/i },
    { text: 'Your last vegetable was a potato chip.', when: /cook|fruit|food|breakfast|meal/i },
    { text: 'Your muscles are on hunger strike. Both of them.', when: /protein|creatine/i },
    { text: 'It is powder and water. A toddler could do it.', when: /protein|creatine/i },
    { text: 'You live like a raccoon with a lease. Clean it.', when: /dishes|laundry|ironing|clean|tidy|wipe/i },
    { text: 'Your mess has started paying rent.', when: /dishes|laundry|ironing|clean|tidy|wipe/i },
    { text: 'Beaten by housework. It does not even fight back.', when: /dishes|laundry|ironing|clean|tidy|wipe/i },
    { text: 'Take the trash out. People will think you two are dating.', when: /trash/i },
  ];
  const WIN = [
    'Wow. You did a thing. Alert the press.',
    'About damn time. Glaciers have overtaken you.',
    'See? You were lying about being tired.',
    'Look who can do the bare minimum. Next.',
    'Even a broken clock moves sometimes.',
    'One down. Do not faint.',
    'The couch is crying. Good. Keep going.',
    'Who are you, and what did you do with the lazy one?',
    'Do not smile yet. You still have the rest to ruin.',
    'Scientists are baffled. You moved.',
    'Not completely useless. I will need to update my notes.',
    'Hell is annoyed. It had your room ready.',
    'You want a medal? Finish the list first.',
    'Careful. Do that again and people will expect things.',
  ];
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
    DRIVE, WIN, MAX: 125, fresh,
    lines: (quotes) => listOf(quotes, 'drive'),
    // Both return nothing when every line was removed.
    drive(openNames, quotes) {
      const list = listOf(quotes, 'drive'), ok = (l) => fits(l, openNames);
      return list.some(ok) ? draw(list, ok).text : '';
    },
    win(quotes) {
      const list = listOf(quotes, 'win');
      return list.length ? draw(list, () => true).text : '';
    },
  };
})(globalThis);
