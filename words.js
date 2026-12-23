// The voice. It attacks excuses and wasted time, never the person's worth.
// `when` limits a line to days where a matching task is still open.
(function (root) {
  const DRIVE = [
    { text: 'Picture the last hour of your life. What will you wish you had done today? You can still go and do it.' },
    { text: 'If you died right now, this would be the whole story. Would you be happy with this ending?' },
    { text: 'Unachieved potential is worse than no potential at all. You know exactly what you are taking to the grave.' },
    { text: 'Who is going to carry the boats? Who is going to carry the logs? You are. Now go and take their souls.' },
    { text: 'What are you going to say at the end? That you had the time, the body and the talent, and that you were tired?' },
    { text: 'This is your life. There is no other time, no other body and no second round. This one, while you read this.' },
    { text: 'Everything you could have done and never did will be sitting next to your bed at the end. Make that crowd smaller.' },
    { text: 'The hardest meeting of your life will be with the person you could have become. Go and close the distance.' },
    { text: 'One day somebody will sum up your whole life in ten minutes. Give them something worth saying.' },
    { text: 'You get a few thousand mornings if you are lucky. One of them was today. What did you buy with it?' },
    { text: 'Nobody at the end wishes for one more hour on the couch. They wish for the hour you are holding right now.' },
    { text: 'Would you be happy with this? Look at the day you have built so far, and answer as if nobody is listening.' },
    { text: 'Get busy living or get busy dying.' },
    { text: 'This is your life, and it is ending one minute at a time.' },
    { text: 'This second you could be in the gym, building muscle for life. That second is gone.', when: /gym|train|lift|workout|run/i },
    { text: 'Muscle is a pension. You skipped today\'s payment.', when: /gym|train|lift|workout|run/i },
    { text: 'The weights do not care how you feel. Go anyway.', when: /gym|train|lift|workout/i },
    { text: 'Feed the body or it feeds on you.', when: /cook|food|breakfast|meal|kitchen/i },
    { text: 'You live in that mess because you allow it.', when: /clean|tidy|wipe|dishes|laundry/i },
    { text: 'Put the phone down and get your sleep. Tomorrow needs a weapon.', when: /phone|evening|sleep|bed/i },
    { text: 'One body. No spare parts. No second delivery.' },
    { text: 'This body has to carry you to the very end. Go service it.' },
    { text: 'Being alive is a miracle. You are spending it on a chair.' },
    { text: 'Unfulfilled potential weighs more than any barbell.' },
    { text: 'You only get one life. This is not the rehearsal.' },
    { text: 'You will never be this young again. Move.' },
    { text: 'That is not tiredness. That is fear wearing pyjamas.' },
    { text: 'Lazy is a decision. You are making it right now.' },
    { text: 'Scared? Good. Do it scared.' },
    { text: 'Nobody is coming. It was always going to be you.' },
    { text: 'Your excuses are well trained. Are you?' },
    { text: 'The person you could have been is still waiting for you to get up.' },
    { text: 'Comfort is killing you so gently that you say thank you.' },
    { text: 'You are not out of time. You are out of excuses.' },
    { text: 'One day your knees will stop you. Today it is only you.' },
    { text: 'Someone would give everything for the day you are wasting.' },
    { text: 'You have quit before. You know exactly how that feels.' },
    { text: 'Suffer for twenty minutes or regret it for twenty years.' },
    { text: 'Your mind quits first. Drag it along.' },
    { text: 'Every "later" you ever said is buried somewhere behind you.' },
    { text: 'Do it tired. Do it angry. Do it badly. Do it.' },
    { text: 'This chance expires tonight and is never printed again.' },
    { text: 'You are not saving energy. You are leaking life.' },
    { text: 'The door is right there. So is the rest of your life.' },
    { text: 'Stop negotiating with the weakest voice in the room.' },
    { text: 'You did not survive everything so far to lose to a couch.' },
  ];
  const WIN = [
    'We just had a near-death experience. Keep going.', 'That is what alive feels like.', 'Good. Now while it burns.',
    'The excuse is dead. You killed it.', 'You did not want to. You did it anyway.', 'Again. Do not cool down.',
    'That one stays yours forever.', 'Your future body just said thank you.',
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
