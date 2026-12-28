// The narrator (3.8): what he or she says, and when a remark may be made. Pure: no page, no sound, no clock of its own,
// so Node can test it. The voices are made beforehand from these very words by scripts/narrator.py: change a line here
// and it has to be spoken again (test/narrator.test.js says which).
(function (root) {
  'use strict';
  const MIN = 60000;
  /** The voices; each has a file in src-tauri/narrator. */
  const VOICES = [
    { id: 'grace', name: 'Grace', who: 'Woman, warm and lively' }, { id: 'ruby', name: 'Ruby', who: 'Woman, full and sure of herself' },
    { id: 'willow', name: 'Willow', who: 'Woman, soft, almost a whisper' }, { id: 'florence', name: 'Florence', who: 'Woman, British' },
    { id: 'ivy', name: 'Ivy', who: 'Woman, like Grace, freer in her rhythm' }, { id: 'violet', name: 'Violet', who: 'Woman, like Florence, freer in her rhythm' },
    { id: 'fable', name: 'Fable', who: 'Man, a storyteller' }, { id: 'george', name: 'George', who: 'Man, calm and deep' },
    { id: 'lewis', name: 'Lewis', who: 'Man, low and slow' }, { id: 'daniel', name: 'Daniel', who: 'Man, matter-of-fact' },
  ];
  /** How often: the quiet time after each remark, in minutes. */
  const OFTEN = { rarely: { name: 'Rarely', gap: 20 }, sometimes: { name: 'Sometimes', gap: 8 }, often: { name: 'Often', gap: 3 } };

  // what happened -> the lines for it. Never a name, a number or anything else that is somebody's own.
  const LINES = {
    intro: ['So. There is to be a narrator. I shall try not to get in the way of the story.'],
    morning: [
      'Good morning. The computer was switched on, and with it, a great many intentions.',
      'It was morning. The day had not yet been told what was expected of it.',
      'Morning. The calendar looked up, a little startled, and pretended to have been ready all along.',
      'And so the day began, as days do, somewhat before anybody had agreed to it.',
      'Good morning. Nothing has gone wrong yet. Let us enjoy that for a moment.',
      'The window opened. Behind it, everything was exactly as it had been left. Everything, I am afraid, included the tasks.',
    ],
    afternoon: [
      'Good afternoon. The morning had been used, and there was no use asking for what.',
      'It was the afternoon, the part of the day in which plans meet the people who made them.',
      'The afternoon began. It was not the beginning of the day, but it was a beginning, and those are not to be wasted.',
      'Good afternoon. We shall simply say that the story starts here.',
    ],
    evening: [
      'Good evening. Most stories would have ended by now. This one had other ideas.',
      'It was evening. The light had gone soft, and so had the deadlines.',
      'Good evening. Whatever the day had been, there was still a little of it left.',
      'The evening arrived, and with it the feeling that now, at last, things might be done quietly.',
    ],
    late: [
      'It is very late. The documents will still be here tomorrow. I have checked.',
      'At this hour, even the narrator lowers the voice.',
      'The night had gone on for quite some time. Nobody would have minded if it ended here.',
      'It was the hour at which every idea seems brilliant. Write it down. Read it in daylight.',
      'Somewhere, a bed was being very patient.',
    ],
    add: [
      'A new task. The others had been expecting to be done first.',
      'Something was written down, and at once it felt almost finished. It was not.',
      'A task was added to the list. The list said nothing. It had learned not to.',
      'And there it stood: a new task, full of hope, with no idea what had happened to the ones before it.',
      'One more thing to do. In a sense, that is what the future is made of.',
      'The task was noted. It would be remembered now, whether anyone liked it or not.',
    ],
    done: [
      'Done. A small box was ticked, and somewhere a great deal of quiet applause was imagined.',
      'And just like that, it was over. The task never saw it coming.',
      'A task was finished. The narrator had prepared a longer speech, but really, that says it all.',
      'Done. Notice how the world did not change. And yet, slightly, it did.',
      'It was ticked off, firmly, by someone who meant it.',
      'One fewer. It is not a victory, exactly. But I am willing to call it one.',
      'The task was complete. It is a rare word, complete. Let it stand for a second.',
    ],
    ten: [
      'Ten tasks in one day. I had only written remarks for three.',
      'Ten things done today. At this point the story is less about whether, and more about how.',
      'Ten. There are people in books who achieve less, and they get statues.',
    ],
    later: [
      'The task was moved to another day. Again. By now it had seen more of the calendar than most.',
      'Later, it was decided. Later had been chosen so often that it was starting to feel at home.',
      'And the task travelled on into the future, waving, as it had waved before.',
    ],
    snooze: [
      'Snooze was pressed. The reminder, to its credit, said nothing.',
      'The reminder was asked to come back later. It would. That is the thing about reminders.',
      'A few more minutes, then. Nobody was counting. Well. One of us was.',
      'It was put off, gently, the way one closes a door on somebody who is still talking.',
    ],
    title: [
      'The document now had a title. It was a strong start. It was also, at this point, the whole document.',
      'The title was finished. Beneath it lay a white page, and the white page was not in a hurry.',
      'There was a title, and then there was silence. Many great works have begun like this. So have many others.',
    ],
    hour: [
      'One hour, without once wandering off. Nobody would believe it. But I saw.',
      'An hour had passed in the same place. It is what the wise call concentration, and what the back calls something else.',
      'An hour of work. This would be a fine moment to look at something further away than a screen.',
      'A whole hour. The tea, if there was tea, had long since given up.',
    ],
    again: [
      'The page was opened. It was closed. It was opened again. It had not changed, but one never knows.',
      'Back again. Whatever was being looked for, it was evidently shy.',
      'There, and back, and there again. From up here, it looks rather like a dance.',
      'It was the same place as before. The visitor nodded to it, as one does.',
    ],
    wall: [
      'The view was changed. The work in front of it stayed exactly the same, but it did look better.',
      'A new background. It was important to get this right before starting. It always is.',
      'And the scenery changed, as it does in the theatre, while the actor pretended not to notice.',
      'A different sky, then. There is nothing wrong with wanting a different sky.',
    ],
    theme: [
      'The light was changed. It is remarkable how much of a decision that can feel like.',
      'Light to dark, or dark to light. The words on the page did not mind either way.',
    ],
    win: [
      'The computer lost. It will say that it was thinking about something else.',
      'Victory. It was only a game, of course. It is only ever only a game when one has won.',
      'And the player won, which the narrator had expected all along, and would like that noted.',
    ],
    lose: [
      'The computer won. It took no pleasure in it. It does not take pleasure in anything. That is rather its advantage.',
      'It was lost, but it was lost with style, and style is not recorded in the score.',
      'A defeat. The pieces went back to their places, as if nothing had been said.',
      'Not this time. The board had seen worse, and it had seen better, and it kept both to itself.',
    ],
    play: [
      'And now, a game. A short one. They are all short ones, at the beginning.',
      'Work had been invited to wait outside. It took a seat. It had brought a book.',
      'A game was opened, strictly for the good of the mind.',
      'It was time for a pause. No explanation was asked for, and yet one felt it hanging in the air.',
    ],
    extreme: [
      'Extreme, it said, and Extreme was chosen. There were easier ones. They were right there.',
      'Eighty one little squares, and most of them empty. Some people climb mountains instead.',
    ],
    solved: [
      'Every number had found its place. It is more than can be said for most of us.',
      'Solved. The numbers had known all along, of course. They were just waiting to be asked properly.',
    ],
    pet: [
      'Somebody was petted. The rest of the story will have to wait. This was more important.',
      'A small kindness, to somebody made of a few lines of light. It counted all the same.',
      'And there was petting. I have nothing to add. I would only spoil it.',
    ],
    updated: [
      'Something was different today. Helium had been changed in the night. It hoped it would be noticed, and also that it would not.',
      'A new version. The old one left without a word. It had always been like that.',
    ],
    idle: [
      'Nothing happened for a while. The narrator described it anyway.',
      'The window was open, and nobody was doing anything to it. It was rather peaceful.',
      'There was a long pause here. In a film, there would be rain.',
      'Perhaps there was tea. One can only hope so.',
      'Time went by. It had not been asked to, but it is like that.',
    ],
    focus: [
      'The time was up. What had been done in it was done, and nobody could take that back.',
      'And there it ended: a stretch of real attention, a thing so rare that museums should ask for it.',
      'A break now. An honest one. With standing up.',
    ],
    card: [
      'A card was moved from one column to another. This is what progress looks like, seen from the side.',
      'A card reached the last column. It had travelled perhaps ten centimetres. It had been a long way.',
    ],
    note: [
      'A note was made. It was going to be found one day, and it would be a pleasure, or a riddle.',
      'It was written down, so that it could safely be forgotten. That is the whole secret of notes.',
    ],
    event: [
      'Something was put in the calendar. A small piece of the future now had a name.',
      'An appointment. The day in question did not know about it yet.',
      'And so an hour that had been free was free no longer. It took it very well.',
    ],
    undo: [
      'It was undone. As far as this story is concerned, it never happened. I did see it, though.',
      'Back one step. If only everything had that button.',
    ],
    office: [
      'A document was opened. The cursor blinked. It can do this all day.',
      'The page was white, the cursor was black, and between the two of them lay everything that had to be said.',
      'The document had been waiting. It would never admit it.',
    ],
    search: [
      'Something was being looked for. It was, in all likelihood, exactly where it had been put.',
      'And it was found. It had never been lost, it said. It had been here the whole time.',
    ],
  };
  const all = [];
  for (const [when, list] of Object.entries(LINES)) list.forEach((text, i) => all.push({ id: `${when}-${i + 1}`, when, text }));
  const byId = new Map(all.map((l) => [l.id, l]));

  /** A short sum of the words, kept with their sound: tells when a line was changed but not spoken again. */
  function sum(text) { let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0; return h.toString(16).padStart(8, '0'); }

  const num = (v, or) => (Number.isFinite(v) ? v : or);
  const hhmm = (v, or) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : or);
  /** The saved settings made whole; anything odd becomes what it is at first. Off until somebody turns it on. */
  function clean(s) {
    const o = s && typeof s === 'object' ? s : {}, said = Array.isArray(o.said) ? o.said.filter((x) => byId.has(x)) : [];
    return {
      on: o.on === true, voice: VOICES.some((v) => v.id === o.voice) ? o.voice : VOICES[0].id, often: Object.hasOwn(OFTEN, o.often) ? o.often : 'rarely',
      volume: Math.max(0.1, Math.min(1, num(o.volume, 0.8))), words: o.words !== false, night: o.night === true, from: hhmm(o.from, '22:00'), to: hhmm(o.to, '08:00'),
      said: [...new Set(said)], last: Math.max(0, num(o.last, 0)), day: typeof o.day === 'string' ? o.day.slice(0, 10) : '', version: typeof o.version === 'string' ? o.version.slice(0, 40) : '',
    };
  }
  const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  /** Whether `at` (a Date) lies in the quiet hours, which may go over midnight. The same time twice is no time at all. */
  function hushed(s, at) {
    if (!s.night) return false;
    const a = mins(s.from), b = mins(s.to), n = at.getHours() * 60 + at.getMinutes();
    return a <= b ? n >= a && n < b : n >= a || n < b;
  }
  /** Which greeting belongs to this hour. */
  const greeting = (hour) => (hour < 5 ? 'late' : hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening');
  /**
   * May a remark be made now? '' when it may, else why not. `busy` is whatever is in the way, as the page sees it.
   * After midnight there are only the late lines, the greeting and nothing that teases.
   */
  function whyNot(s, when, at, busy) {
    if (!s.on) return 'off';
    if (!LINES[when]) return 'nothing to say';
    if (busy) return busy;
    if (hushed(s, at)) return 'quiet hours';
    if (at.getHours() < 5 && !NIGHT.has(when)) return 'night';
    const since = at.getTime() - s.last;
    if (since >= 0 && since < OFTEN[s.often].gap * MIN) return 'too soon'; // a clock set back does not silence it for days
    return '';
  }
  const NIGHT = new Set(['late', 'pet', 'updated', 'solved', 'done']);
  /** The next line for this: one that was not said since all of its kind were, and never the same twice in a row. */
  function pick(said, when, random) {
    const own = all.filter((l) => l.when === when); if (!own.length) return null;
    const rest = own.filter((l) => !said.includes(l.id)), last = [...said].reverse().find((id) => byId.get(id).when === when);
    const from = rest.length ? rest : own.length > 1 ? own.filter((l) => l.id !== last) : own;
    return from[Math.min(from.length - 1, Math.floor(random() * from.length))];
  }
  /** What is remembered after a line: when all of its kind have been said, they begin anew. */
  function remember(said, line) {
    const own = all.filter((l) => l.when === line.when).map((l) => l.id), next = [...said.filter((x) => x !== line.id), line.id];
    return own.every((id) => next.includes(id)) ? next.filter((id) => !own.includes(id) || id === line.id) : next;
  }
  /** Counts what only means something when it is repeated: `times` within `span` ms. Keeps no more than it needs. */
  function counter(times, span) {
    const seen = new Map();
    return (key, now) => {
      const at = (seen.get(key) || []).filter((t) => now - t < span); at.push(now); seen.delete(key); seen.set(key, at);
      if (seen.size > 50) seen.delete(seen.keys().next().value);
      if (at.length < times) return false; seen.delete(key); return true;
    };
  }
  const api = { VOICES, OFTEN, LINES, all, byId, sum, clean, hushed, greeting, whyNot, pick, remember, counter };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Narrator = api;
})(typeof window !== 'undefined' ? window : globalThis);
