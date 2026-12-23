// Lines from history for under the greeting (3.4). Pure: no page, no state.
// Loaded by the page and by test/quotes.test.js.
//
// Each one says where it is from. `src` null means "attributed": people have long said it was
// theirs, but no writing of the time shows it. Words by people long dead, in short translations.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Quotes = factory();
})(typeof self !== 'undefined' ? self : this, () => {
  'use strict';
  const LIST = [
    ['I came, I saw, I conquered.', 'Julius Caesar', 'after the battle of Zela, 47 BC, in Suetonius'],
    ['The die is cast.', 'Julius Caesar', 'crossing the Rubicon, 49 BC, in Suetonius'],
    ['Men willingly believe what they wish to be true.', 'Julius Caesar', 'The Gallic War, book 3'],
    ['Make haste slowly.', 'Augustus', 'in Suetonius'],
    ['I found Rome a city of bricks and left it a city of marble.', 'Augustus', 'in Suetonius'],
    ['There is no spot on my body without the scar of a sword, a spear or an arrow. May the eyes of cowards never sleep.', 'Khalid ibn al-Walid', null],
    ['The sea is behind you, and the enemy is before you.', 'Tariq ibn Ziyad', 'the speech of 711, as told by al-Maqqari'],
    ['Victory is changing the hearts of your opponents by gentleness and kindness.', 'Saladin', null],
    ['Travelling leaves you speechless, then turns you into a storyteller.', 'Ibn Battuta', null],
    ['Impossible is a word found only in the dictionary of fools.', 'Napoleon Bonaparte', null],
    ['From the sublime to the ridiculous is but a step.', 'Napoleon Bonaparte', 'to the Abbé de Pradt, 1812'],
    ['Victory belongs to the most persevering.', 'Napoleon Bonaparte', null],
    ['Ability is of little account without opportunity.', 'Napoleon Bonaparte', null],
    ['Stand out of my sunlight.', 'Diogenes', 'to Alexander the Great, in Diogenes Laërtius'],
    ['I am a citizen of the world.', 'Diogenes', 'in Diogenes Laërtius'],
    ['I am looking for a human being.', 'Diogenes', 'with a lit lamp, in broad daylight, in Diogenes Laërtius'],
    ['He has the most who is most content with the least.', 'Diogenes', null],
    ['There is nothing impossible to him who will try.', 'Alexander the Great', null],
    ['We will either find a way or make one.', 'Hannibal', null],
    ['Come and take them.', 'Leonidas', 'asked to give up his weapons, in Plutarch'],
    ['I will not be led in a triumph.', 'Cleopatra', 'in Livy'],
    ['Know the enemy and know yourself, and in a hundred battles you will never be in peril.', 'Sun Tzu', 'The Art of War, chapter 3'],
    ['Victorious warriors win first and then go to war.', 'Sun Tzu', 'The Art of War, chapter 4'],
    ['The soul is dyed the colour of its thoughts.', 'Marcus Aurelius', 'Meditations, book 5'],
    ['Waste no more time arguing what a good person should be. Be one.', 'Marcus Aurelius', 'Meditations, book 10'],
    ['The best revenge is not to be like your enemy.', 'Marcus Aurelius', 'Meditations, book 6'],
    ['We suffer more often in imagination than in reality.', 'Seneca', 'Letters, 13'],
    ['It is not because things are difficult that we do not dare. It is because we do not dare that they are difficult.', 'Seneca', 'Letters, 104'],
    ['While we are postponing, life speeds by.', 'Seneca', 'Letters, 1'],
    ['People are disturbed not by things, but by the views they take of them.', 'Epictetus', 'Enchiridion, 5'],
    ['No great thing is created suddenly.', 'Epictetus', 'Discourses, book 1'],
    ['The unexamined life is not worth living.', 'Socrates', 'in Plato, Apology'],
    ['The beginning is the most important part of the work.', 'Plato', 'The Republic, book 2'],
    ['One swallow does not make a summer.', 'Aristotle', 'Nicomachean Ethics, book 1'],
    ['The roots of education are bitter, but the fruit is sweet.', 'Aristotle', 'in Diogenes Laërtius'],
    ['You could not step twice into the same river.', 'Heraclitus', 'in Plato, Cratylus'],
    ['Character is destiny.', 'Heraclitus', 'fragment 119'],
    ['Life is short, the art long.', 'Hippocrates', 'Aphorisms'],
    ['Give me a place to stand, and I will move the earth.', 'Archimedes', 'in Pappus of Alexandria'],
    ['Time is the wisest counsellor of all.', 'Pericles', 'in Plutarch'],
    ['Fortune favours the bold.', 'Virgil', 'the Aeneid, book 10'],
    ['They can because they think they can.', 'Virgil', 'the Aeneid, book 5'],
    ['Begin. To have begun is half the work: dare to be wise.', 'Horace', 'Epistles, book 1'],
    ['Gratitude is not only the greatest of virtues, but the parent of all the others.', 'Cicero', 'For Plancius, 54 BC'],
    ['I would rather people asked why I have no statue than why I have one.', 'Cato the Elder', 'in Plutarch'],
    ['To know what you know, and to know what you do not know: that is knowledge.', 'Confucius', 'Analects, 2'],
    ['What you do not want done to yourself, do not do to others.', 'Confucius', 'Analects, 15'],
    ['A journey of a thousand miles begins beneath one’s feet.', 'Lao Tzu', 'Tao Te Ching, 64'],
    ['He who conquers others is strong. He who conquers himself is mighty.', 'Lao Tzu', 'Tao Te Ching, 33'],
    ['Learning never exhausts the mind.', 'Leonardo da Vinci', null],
    ['I have the body of a weak and feeble woman, but I have the heart and stomach of a king.', 'Elizabeth I', 'at Tilbury, 1588'],
    ['And yet it moves.', 'Galileo Galilei', null],
    ['I think, therefore I am.', 'René Descartes', 'Discourse on the Method, 1637'],
    ['If I have seen further, it is by standing on the shoulders of giants.', 'Isaac Newton', 'letter to Robert Hooke, 1675'],
    ['Well done is better than well said.', 'Benjamin Franklin', 'Poor Richard’s Almanack, 1737'],
    ['Lost time is never found again.', 'Benjamin Franklin', 'Poor Richard’s Almanack, 1748'],
    ['That brain of mine is something more than merely mortal, as time will show.', 'Ada Lovelace', 'letter, 1843'],
    ['In the fields of observation, chance favours only the prepared mind.', 'Louis Pasteur', 'lecture at Lille, 1854'],
    ['I never gave or took an excuse.', 'Florence Nightingale', 'letter, 1861'],
    ['He who has a why to live can bear almost any how.', 'Friedrich Nietzsche', 'Twilight of the Idols, 1889'],
    ['Nothing in life is to be feared, it is only to be understood.', 'Marie Curie', null],
  ].map(([text, who, src]) => ({ text, who, src }));

  // Every quote comes round once before one comes back: a step that shares no factor with the
  // length walks through all of them, and neighbours are rarely by the same person.
  const STEP = 23;
  /** The quote for a day (whole days since any fixed one), `more` clicks further on. */
  const forDay = (day, more = 0) => LIST[((((day + more) * STEP) % LIST.length) + LIST.length) % LIST.length];
  return { LIST, STEP, forDay };
});
