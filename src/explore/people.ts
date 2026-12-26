// Who everyone is and what they say when greeted. Pure data plus the one shared "who is talking" cell.
export interface Person { name: string; jp: string; role: string; about: string; lines: string[] }

/** The open conversation, written by the dialogue panel and read each frame by the inhabitants. */
export const talk = { id: null as string | null, portrait: null as HTMLCanvasElement | null }

export const PEOPLE: Record<string, Person> = {
  monk: {
    name: 'Eshin', jp: '恵心', role: 'Mountain monk', about: 'Walked down from his temple forty years ago and has not found a reason to walk back.',
    lines: [
      'Ah. You came quietly. Good. The sakura has been in the middle of a sentence since dawn.',
      'I am Eshin. I sweep these petals each morning and they fall again by noon. People call it wasted work. I call it a conversation.',
    ],
  },
  merchant: {
    name: 'Tokuji', jp: '徳次', role: 'Market merchant', about: 'Third-generation trader who can price a teapot by the sound it makes.',
    lines: [
      "Welcome, welcome! Tokuji's the name. If it can be carried across a bridge, I've sold it. If it can't, I've sold the bridge.",
      "The stalls fill up whenever there's a bout on. Folk shout themselves hungry, you see. Have a wander, take your time. Looking costs nothing... I've tried charging for it.",
    ],
  },
  maiden: {
    name: 'Sayo', jp: '小夜', role: 'Shrine maiden', about: 'Tends the little shrine by the torii, and knows every bell on the islands by its note.',
    lines: [
      'Oh! Please, come through on the side of the gate. The middle is left for the kami. They are rather particular about it.',
      "My name is Sayo. When the wind drops, you can hear the bells from three islands answer each other. I've been counting. They never repeat.",
    ],
  },
  apprentice: {
    name: 'Haruto', jp: '陽斗', role: 'Sword apprentice', about: 'Eleven years old, nine hundred practice cuts a day, and not one of them quiet.',
    lines: [
      "Eight hundred and six, eight hundred and... aah! You made me lose count! Now I have to start from... from eight hundred. Yes. Eight hundred.",
      "I'm Haruto! I'm going to fight in the Celestial Arena one day. The master says I hold my sword like a broom. But I'm REALLY good at sweeping, so that's fine!",
    ],
  },
  herbalist: {
    name: 'Yomogi', jp: '蓬', role: 'Herbalist', about: 'Named after mugwort by a mother who knew what she was doing.',
    lines: [
      "Mind your left foot, dear, that's fever-root. No, your other left. There we are.",
      "Yomogi. I gather under the Great Tree, where the shade does half the work. Bitter leaf for the stomach, sweet bark for the cough, and a long walk for nearly everything else.",
    ],
  },
  storyteller: {
    name: 'Kyūemon', jp: '久右衛門', role: 'Storyteller', about: 'Claims to be ninety. Has claimed to be ninety for some time.',
    lines: [
      'Closer, closer, my voice is older than I am. They ask me: Kyūemon, how did a city come to be built inside a hollow mountain?',
      'And I tell them: the mountain was lonely, so it made room. Is it true? Heh. I have told it for sixty years. By now the mountain believes it.',
    ],
  },
  fisherman: {
    name: 'Isaku', jp: '磯吉', role: 'Fisherman', about: 'Left the sea for a pool at the foot of a waterfall. Says the company is better.',
    lines: [
      "Shh. ...No, you're all right. Fish can't hear a thing over that waterfall. I just like the quiet.",
      "Isaku. There's an old carp in here, big as my arm. Caught him eleven times. Put him back eleven times. We've an understanding.",
    ],
  },
  warrior: {
    name: 'Tomoe', jp: '巴', role: 'Arena champion', about: 'Undefeated for six seasons on the Celestial Arena, and a little bored by it.',
    lines: [
      'Stand up straight. ...Better. Few people climb this high just to look at the view.',
      'I am Tomoe. This blade was my grandmother\'s, and so was the scar, in a way: she taught me not to duck. When you feel ready, step onto the stone. Until then, watch your footing.',
    ],
  },
  artist: {
    name: 'Kaede', jp: '楓', role: 'Travelling artist', about: 'Has painted this view thirty-one times and owes someone for the canvas.',
    lines: [
      "Don't move! ...Sorry, not you. The cloud. Oh, it moved. They always do.",
      "I'm Kaede! I came for one afternoon and that was last spring. The light here changes its mind every hour, so I just keep painting. Is there any blue on my face? There's usually blue.",
    ],
  },
  // the seven who were already here
  oldMaster: {
    name: 'Genryū', jp: '玄龍', role: 'Old Master', about: 'Keeper of the Grand Mansion and teacher to half the islands.',
    lines: ['You walk as though the ground might leave. On these islands, that is not foolish.', 'Rest a while in the courtyard. The pond has better lessons than I do, and it does not repeat itself.'],
  },
  rogueNinja: {
    name: 'Kagerō', jp: '陽炎', role: 'Rogue ninja', about: 'Belongs to no clan. Practises where no one is meant to look.',
    lines: ['You saw me. Hm. That makes two people this year.', 'If anyone asks, this corner was empty. If the boy with the broom-grip asks, tell him his elbows are too high.'],
  },
  resident: {
    name: 'Yasuke', jp: '弥助', role: 'Villager', about: 'Farms two terraces and knows everybody\'s news before they do.',
    lines: ["Fine day for it! Whatever it is. I'm Yasuke, from the house just there.", 'Follow the road and you will pass everything worth seeing. Get lost and you will see the rest.'],
  },
  playfulWanderer: {
    name: 'Fūta', jp: '風太', role: 'Wanderer', about: 'Goes where the wind goes, provided the wind stops for lunch.',
    lines: ['Hey, you made it up! Best spot in the whole tree. Look down. No? Suit yourself!', "I'm Fūta. I've slept on every island but one, and I'm saving that one for when I'm bored."],
  },
  mountainKeeper: {
    name: 'Iwao', jp: '巌', role: 'Mountain keeper', about: 'Minds the river, the falls and the paths between them.',
    lines: ['Careful at the rail. The spray makes the boards slick.', 'Name is Iwao. I clear the river when it chokes and leave it be when it sings. Today it sings.'],
  },
  caretaker: {
    name: 'Obaa Ume', jp: '梅', role: 'Garden caretaker', about: 'Has kept the same vegetable garden through forty winters.',
    lines: ['There you are, and thin as a bean pole. Has nobody fed you?', 'Everyone calls me Ume. The radishes are nearly ready. Come back hungry, and wipe your feet.'],
  },
  musician: {
    name: 'Otoha', jp: '音羽', role: 'Wandering musician', about: 'Collects melodies the way others collect debts.',
    lines: ['Listen... there. Between the water and the leaves, there is a third note. I have been chasing it for days.', 'I am Otoha. Stay for one song. It is short, or it is long. It depends on the wind.'],
  },
  // the inmates of Dragon Hail
  bandit: {
    name: 'Gonzō', jp: '権蔵', role: 'Bandit chief', about: 'Robbed the same mountain road for twenty years and was caught asleep beside it.',
    lines: ['HEY! You! You are not a guard. Guards have uglier shoes.', "Gonzō, chief of forty men. Thirty-nine of them said they'd come back for me. I count the bars while I wait. Still eleven."],
  },
  pickpocket: {
    name: 'Ochō', jp: 'お蝶', role: 'Pickpocket', about: 'Lifted a magistrate\'s seal, a general\'s purse and, once, a whole wedding cake.',
    lines: ['A coin for a poor soul? No? Then check your sleeve. ...Ha! Made you look.', "I'm Ochō. I took the warden's keys twice. Trouble is, this door wants two of them, and he has started counting."],
  },
  oldInmate: {
    name: 'Jinbei', jp: '甚兵衛', role: 'Oldest prisoner', about: 'Has been here longer than the roof. Nobody remembers what for, himself included.',
    lines: ['Mm? A new face. Sit, sit. Oh. You are on the other side. Well, sit there, then.', 'They say the dragon guards us. I have listened to it breathe for forty years. It is not guarding. It is dreaming.'],
  },
  smuggler: {
    name: 'Ren', jp: '蓮', role: 'Smuggler', about: 'Ran medicine past the tax boats. Was fast, until he was not.',
    lines: ['Is the great chain still up? You walked it? Then it can be walked. ...Forget I said that.', "Name's Ren. It was only medicine. They called it smuggling because I forgot to ask the people who were selling it for ten times as much."],
  },
  heretic: {
    name: 'Dōkan', jp: '道観', role: 'Condemned monk', about: 'Preached one sermon the governor did not like, and declined to shorten it.',
    lines: ['Peace to you. Forgive me if I do not get up. The floor and I have come to an understanding.', 'They took my beads, my bell and my temple. The silence they left behind is excellent. I would thank them, but they never stay.'],
  },
  ronin: {
    name: 'Shizuma', jp: '静馬', role: 'Disgraced samurai', about: 'Refused an order to burn a village, and gave up his sword at the gate without a word.',
    lines: ['You carry yourself like someone with a choice ahead. Good. Keep it.', 'I was told to light a fire. I did not. That is the whole story, and I would tell it the same way again.'],
  },
}
