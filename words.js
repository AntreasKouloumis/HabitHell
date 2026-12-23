// The voice. It is angry and insulting about excuses, laziness and wasted time, and every line pushes to act.
// `when` limits a line to days where a matching task is still open.
(function (root) {
  const DRIVE = [
    { text: 'This is your life, and it is ending one minute at a time.' },
    { text: 'Get busy living or get busy dying.' },
    { text: 'You came this far to lose to a couch?' },
    { text: 'Get up. You disgust yourself like this.' },
    { text: 'You lied to yourself again. Fix it.' },
    { text: 'Look at you. Reading. Still not moving.' },
    { text: 'Who told you that you had time?' },
    { text: 'You quit so often you are good at it.' },
    { text: 'Say it to the mirror: I gave up. Can\'t? Move.' },
    { text: 'Pathetic hour. Take it back.' },
    { text: 'You want respect? Keep one damn promise.' },
    { text: 'Shut up and start.' },
    { text: 'You are not tired. You are spoiled.' },
    { text: 'What the hell have you done with this day?' },
    { text: 'Your excuse is garbage and you know it.' },
    { text: 'Stop crying. Start sweating.' },
    { text: 'You talk like a killer and live like a pillow.' },
    { text: 'Soft hands. Soft day. Soft life. Sick of it yet?' },
    { text: 'Nobody is stopping you. That should scare you.' },
    { text: 'You are getting older on that chair.' },
    { text: 'Your dreams would spit at this day.' },
    { text: 'Coward. It takes ten minutes.' },
    { text: 'You are begging for a life you refuse to work for.' },
    { text: 'Still scrolling? Still nothing? Still you.' },
    { text: 'Move, or admit you never wanted it.' },
    { text: 'Someone weaker than you already finished this.' },
    { text: 'Your body is rented. The landlord is coming.' },
    { text: 'You waste days like you own a thousand years.' },
    { text: 'Every promise you made is laughing at you.' },
    { text: 'You will be dead for a very long time. Move now.' },
    { text: 'Enough. Get your ass up.' },
    { text: 'This is the version of you that ruins everything. Beat it.' },
    { text: 'You feel bad? Good. Use it.' },
    { text: 'Who let you get this soft? You did.' },
    { text: 'You are the only thing in your way. Kick it.' },
    { text: 'Lazy is stealing your life and you hold the door.' },
    { text: 'You would fire yourself.' },
    { text: 'Do it now or shut up about change.' },
    { text: 'Another day thrown in the trash. By you.' },
    { text: 'You want it easy? Then stay nobody.' },
    { text: 'Your bed won. Your phone won. Where are you?' },
    { text: 'Hate this feeling? Then earn a different one.' },
    { text: 'Tomorrow is where you hide the body.' },
    { text: 'Ten years from now you will curse this hour.' },
    { text: 'The bar is waiting. You are hiding.', when: /gym|train|lift|workout/i },
    { text: 'You skip the gym and wonder why you look like that?', when: /gym|train|lift|workout/i },
    { text: 'Weak is a choice. You keep choosing it.', when: /gym|train|lift|workout/i },
    { text: 'Pick up something heavier than your phone.', when: /gym|train|lift|workout/i },
    { text: 'Your legs work. Use them, you ungrateful bastard.', when: /steps|walk|running|cardio/i },
    { text: 'Ten thousand steps. You have done ten to the fridge.', when: /steps|walk|running|cardio/i },
    { text: 'Get outside. You are growing roots.', when: /steps|walk|running|cardio/i },
    { text: 'You cannot even beat a blanket?', when: /make bed/i },
    { text: 'Make the damn bed.', when: /make bed/i },
    { text: 'Brush them or lose them. Your call, genius.', when: /teeth/i },
    { text: 'Two minutes. Even you can manage two minutes.', when: /teeth/i },
    { text: 'Put the phone down. It owns you.', when: /winddown|sleep|phone/i },
    { text: 'Go to bed. You wreck every morning the night before.', when: /winddown|sleep|phone/i },
    { text: 'You feed yourself like you hate yourself. Stop.', when: /cook|fruit|food|breakfast|meal/i },
    { text: 'You would not feed a dog like this.', when: /cook|fruit|food|breakfast|meal/i },
    { text: 'Too lazy to drink? Seriously?', when: /protein|creatine/i },
    { text: 'You train, then starve the muscle. Idiotic. Drink.', when: /protein|creatine/i },
    { text: 'You live like nobody raised you. Clean it.', when: /dishes|laundry|ironing|clean|tidy|wipe/i },
    { text: 'Your mess stinks. So does the excuse.', when: /dishes|laundry|ironing|clean|tidy|wipe/i },
    { text: 'Beaten by housework. Let that sink in.', when: /dishes|laundry|ironing|clean|tidy|wipe/i },
    { text: 'The trash is still here. So are your excuses. Out.', when: /trash/i },
  ];
  const WIN = [
    'Finally. Next one.',
    'About damn time.',
    'There you are. Do not disappear again.',
    'You hated it. You did it. That is power.',
    'See? You were lying about being tired.',
    'One dead. Kill the next.',
    'Hell wanted you. It can wait.',
    'Do not smile yet. Keep swinging.',
    'That is who you should be every damn day.',
    'Remember this before you quit again.',
    'Good. Now hurt the next one.',
    'Blood is up. Do not sit down.',
    'You just beat the worst part of you.',
    'No applause. Again.',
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
