// book.js: the textbook every player starts with. A light-hearted, in-game field guide (not official UMD material).
// Each chapter: pages (short paragraphs) and one quiz question. Edit or add chapters freely.
export const BOOK = {
  title: 'TERP 101',
  subtitle: 'A Field Guide to College Park',
  chapters: [
    {
      title: 'Welcome, Freshman',
      pages: [
        'Congratulations. You are now a Terrapin. A terrapin is a turtle that lives where fresh water meets salt water, which is a very Maryland thing to be.\n\nThe University of Maryland began in 1856 as the Maryland Agricultural College. It has grown a little since then.',
        'Your mascot is Testudo, a diamondback terrapin. You will hear "Fear the Turtle" a lot. Nobody has ever explained why a turtle is frightening. Do not ask. Just fear it.\n\nTip: the school colours are red, white, black and gold, straight from the Maryland flag.',
      ],
      quiz: { q: 'What kind of animal is Testudo?', a: ['A diamondback terrapin', 'A snapping turtle', 'A blue crab', 'A very determined squirrel'], right: 0 },
    },
    {
      title: 'McKeldin Mall',
      pages: [
        'The long lawn at the heart of campus is McKeldin Mall. McKeldin Library sits at one end of it. On a fall afternoon the Mall is the best place on campus to do nothing at all.\n\nBrick paths cross it in every direction. People will still walk across the grass.',
        'In October the trees around the Mall turn red, orange and gold. Leaves pile up on the brick walks. Somebody always jumps in a pile. It might as well be you.\n\nField exercise: find the reddest leaf on the Mall.',
      ],
      quiz: { q: 'Which library sits at the end of the Mall?', a: ['Hornbake Library', 'McKeldin Library', 'The Armory', 'Stamp'], right: 1 },
    },
    {
      title: 'The Ways of Testudo',
      pages: [
        'A bronze Testudo stands on a granite pedestal in front of McKeldin Library. Rub his nose for luck before an exam. Generations of students have, which is why his nose is shinier than the rest of him.\n\nIn this game, walk up to him and press E (or tap the hand button). Rub as often as you like.',
        'During finals, students leave offerings at Testudo: snacks, notes, small objects, hopes and dreams. The more an offering means to you, the more luck it brings. That is how luck works. Probably.\n\nIn this game, press F at Testudo (or tap the gift button) to offer something from your bag for bonus XP.',
      ],
      quiz: { q: 'What do students rub on Testudo for luck?', a: ['His shell', 'His tail', 'His nose', 'His pedestal'], right: 2 },
    },
    {
      title: 'Getting Around',
      pages: [
        'Campus is big. Your legs are tired. Luckily there are Lime scooters parked all over campus. Walk up to one and press E to hop on, and E again to step off. Cannot find one? Press L (or tap the scooter button) and a Lime rolls right up to you. Hold Shift while riding for turbo. Flames are normal. Probably.\n\nRiding a Lime earns XP. Riding a Lime straight across a lawn is called "cutting through campus" and earns even more XP. Your RA does not approve.',
        'Other ways to get around: Shuttle-UM buses, bikes, and walking very fast while pretending you are not late.\n\nSprint with Shift (or the run button). It does not make you any less late, but it feels like it does.',
      ],
      quiz: { q: 'What does "cutting through campus" mean in this game?', a: ['Taking a shortcut through a building', 'Riding a Lime across a lawn', 'Skipping class', 'Taking the shuttle'], right: 1 },
    },
    {
      title: 'Places to Study (or Nap)',
      pages: [
        'McKeldin Library is the big one. Hornbake Library faces its own brick plaza, with science buildings like Biology-Psychology and Microbiology nearby.\n\nThe Edward St. John Learning and Teaching Center (ESJ) is newer, with lots of glass and classrooms built for group work.',
        'Stamp Student Union is where you go for food, friends, and the forty minutes between classes. The Armory is an old brick hall that has hosted everything from drills to events with free T-shirts.\n\nH.J. Patterson Hall is a classic brick building with white columns. Classic.',
      ],
      quiz: { q: 'Which building is the student union?', a: ['ESJ', 'H.J. Patterson Hall', 'Stamp', 'Microbiology'], right: 2 },
    },
    {
      title: 'Becoming a Senior (and Beyond)',
      pages: [
        'You start as a Freshman. Earn XP and you will become a Sophomore, a Junior, a Senior… and then it keeps going. Super Senior. Ultra Senior. Señor Senior. Then grad school: Grad Student, TA, PhD Candidate, Professor, Dean, University President… and one day, a Testudo Legend.\n\nThere is no shame in staying. The Mall is beautiful in the fall.',
        'How to earn XP: rub Testudo\'s nose. Leave offerings. Ride Limes. Collect things people have dropped around campus. Read this book. Some things are hidden. Look behind buildings and under trees.\n\nThis concludes your textbook. You have read more of it than most people read of theirs.',
      ],
      quiz: { q: 'Which level comes after Super Senior?', a: ['Mega Senior', 'Ultra Senior', 'Graduate', 'Señor Senior'], right: 1 },
    },
  ],
};
