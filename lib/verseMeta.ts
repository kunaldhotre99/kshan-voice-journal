import type { Theme } from "./types";

/**
 * Pastoral copy and match hints for verses whose Sanskrit lives in data/corpus.json.
 * Do not put Devanagari here. Bridges name exactly one verse id.
 */
export type VerseCopy = {
  reading: string;
  translation: string;
  themes: Theme[];
  keywords: string[];
  bridge: string;
  practice: string;
  takeaway: string;
  topicFallback: string;
};

export const VERSE_COPY: Record<string, VerseCopy> = {
  "2.3": {
    reading: `klaibyam ma sma gamah partha naitat tvayy upapadyate |
kshudram hridaya-daurbalyam tyaktvottishtha parantapa ||`,
    translation: `Do not give in to this weakness, Arjuna. It does not become you. Cast off this small faintness of heart, and stand up.`,
    themes: ["self-doubt", "fear"],
    keywords: ["6:faint of heart", "6:too weak to", "5:cannot face it", "4:give up on myself"],
    bridge: `Bhagavad Gita 2.3 is not a shout to be braver than you feel. It names a small collapse of heart and says that collapse is not the truth of you.`,
    practice: `For {topic}, stand up into the next ordinary step before you decide what you are capable of.`,
    takeaway: `The faintness is real, and it is not the whole of you.`,
    topicFallback: `this`,
  },
  "2.11": {
    reading: `ashochyan anvashochas tvam prajna-vadamsh cha bhashase |
gatasun agatasumsh cha nanushochanti panditah ||`,
    translation: `You grieve for what should not be grieved, and you speak words that sound like wisdom. The wise do not grieve for the dead or for the living.`,
    themes: ["grief"],
    keywords: ["6:should not be this sad", "6:why am i grieving", "5:grieving for"],
    bridge: `Bhagavad Gita 2.11 does not scold the tears. It separates the love from the story that the loss has ruined the one you love.`,
    practice: `Let {topic} be love, without making grief the only true thing you are allowed to say.`,
    takeaway: `Grief can be love. It does not have to be a verdict.`,
    topicFallback: `this loss`,
  },
  "2.13": {
    reading: `dehino 'smin yatha dehe kaumaram yauvanam jara |
tatha dehantara-praptir dhiras tatra na muhyati ||`,
    translation: `As the embodied one passes through childhood, youth, and old age in this body, so it passes to another body. A steady person is not confused by that.`,
    themes: ["grief", "change"],
    keywords: ["5:growing older", "5:seasons of a life", "4:another chapter"],
    bridge: `Bhagavad Gita 2.13 sets a life inside a longer continuity: childhood, youth, age, and what follows are passages, not erasures.`,
    practice: `You do not have to solve {topic} today. You only have to stay steady inside the season you are actually in.`,
    takeaway: `This season is a passage, not the end of you.`,
    topicFallback: `this season`,
  },
  "2.14": {
    reading: `matra-sparshas tu kaunteya shitoshna-sukha-duhkha-dah |
agamapayino 'nityas tams titikshasva bharata ||`,
    translation: `Contact with the world, Arjuna, brings cold and heat, pleasure and pain. These come and go. They do not last. Endure them.`,
    themes: ["anxiety", "change"],
    keywords: ["6:come and go", "5:will not last", "4:chest feels tight", "4:these sensations"],
    bridge: `Bhagavad Gita 2.14 treats the weather of the body and the mind as weather. Heat, ache, pleasure, and dread arrive, and they also leave.`,
    practice: `You do not have to make {topic} into a permanent climate. Stay with it while it is here, and do not build a house in it.`,
    takeaway: `This feeling came. It does not get to stay forever.`,
    topicFallback: `this feeling`,
  },
  "2.15": {
    reading: `yam hi na vyathayanty ete purusham purusharshabha |
sama-duhkha-sukham dhiram so 'mritatvaya kalpate ||`,
    translation: `The person whom these do not shake, who stays even in pain and in pleasure, is fit for what does not die.`,
    themes: ["equanimity"],
    keywords: ["6:ups and downs", "6:joy and sorrow", "5:unshaken"],
    bridge: `Bhagavad Gita 2.15 is about the person who can feel both sides of a day without being recruited by either one.`,
    practice: `Let {topic} be felt fully, and let it not be the one who decides who you are tonight.`,
    takeaway: `Feel the swing of the day without handing it the pen.`,
    topicFallback: `the swing of this`,
  },
  "2.20": {
    reading: `na jayate mriyate va kadachin
nayam bhutva bhavita va na bhuyah |
ajo nityah shashvato 'yam purano
na hanyate hanyamane sharire ||`,
    translation: `It is never born and it never dies. It is not something that comes into being and then comes to be again. Unborn, eternal, everlasting, and ancient, it does not die when the body dies.`,
    themes: ["grief"],
    keywords: ["6:not really gone", "5:still here somehow", "4:the soul"],
    bridge: `Bhagavad Gita 2.20 speaks to the part of a person that a funeral cannot reach. The body ends. The verse says the self does not.`,
    practice: `When {topic} feels like an ending of everything, keep one distinction: what you loved is not identical with what was buried or lost.`,
    takeaway: `What ends in the body is not the whole of a person.`,
    topicFallback: `this ending`,
  },
  "2.22": {
    reading: `vasamsi jirnani yatha vihaya
navani grihnati naro 'parani |
tatha sharirani vihaya jirnany
anyani samyati navani dehi ||`,
    translation: `As a person leaves worn-out clothes and takes other, new ones, so the embodied one leaves worn-out bodies and enters other new ones.`,
    themes: ["grief", "change"],
    keywords: ["5:worn out", "5:like old clothes", "4:cast off"],
    bridge: `Bhagavad Gita 2.22 uses the plain image of clothes. A life is worn, and the wearer is not thrown out with the cloth.`,
    practice: `Hold {topic} as something that was lived in, not as proof that nothing continues.`,
    takeaway: `What wore out was the garment, not the one who wore it.`,
    topicFallback: `what wore out`,
  },
  "2.27": {
    reading: `jatasya hi dhruvo mrityur dhruvam janma mritasya cha |
tasmad apariharye 'rthe na tvam shochitum arhasi ||`,
    translation: `For one who is born, death is certain, and for one who has died, birth is certain. So you should not grieve over what cannot be turned aside.`,
    themes: ["grief"],
    keywords: ["10:funeral", "8:expecting him", "8:expecting her", "8:miss dad", "6:passed away"],
    bridge: `Bhagavad Gita 2.27 does not hurry you past missing someone. It tells the truth that what is born will die, and that this fact was never yours to negotiate.`,
    practice: `You can love {topic} without spending the day arguing with a fact that will not move.`,
    takeaway: `Love them, and stop bargaining with what cannot be reversed.`,
    topicFallback: `them`,
  },
  "2.38": {
    reading: `sukha-duhkhe same kritva labhalabhau jayajayau |
tato yuddhaya yujyasva naivam papam avapsyasi ||`,
    translation: `Seeing victory and defeat, profit and loss, joy and sorrow as one and the same, give yourself to the fight. Fighting this way, you will not incur sin.`,
    themes: ["equanimity", "decisions"],
    keywords: ["8:victory and defeat", "6:gain and loss", "5:win or lose"],
    bridge: `Bhagavad Gita 2.38 asks you to enter the hard thing while refusing to let winning or losing become the meaning of the day.`,
    practice: `Show up for {topic} as if both outcomes are survivable, because the verse says the harm is in the clinging, not in the effort.`,
    takeaway: `Enter the day. Do not let the scoreboard own you.`,
    topicFallback: `the effort`,
  },
  "2.40": {
    reading: `nehabhikrama-nasho 'sti pratyavayo na vidyate |
sv-alpam apy asya dharmasya trayate mahato bhayat ||`,
    translation: `In this, no undertaking is lost, and no reverse is found. Even a little of this dharma protects a person from great fear.`,
    themes: ["fear", "discipline"],
    keywords: ["7:afraid to start", "6:no use starting", "4:small step"],
    bridge: `Bhagavad Gita 2.40 is the verse for a beginning that feels too small to count. It says a true start is not wasted, and it is already a shelter from fear.`,
    practice: `Let {topic} begin smaller than your fear wants it to be. A little, here, is not nothing.`,
    takeaway: `A small true start is already protection.`,
    topicFallback: `this`,
  },
  "2.41": {
    reading: `vyavasayatmika buddhir ekeha kuru-nandana |
bahu-shakha hy anantash cha buddhayo 'vyavasayinam ||`,
    translation: `Here the resolute understanding is single, Arjuna. The understandings of the unresolved branch without end.`,
    themes: ["overwhelm", "discipline"],
    keywords: ["8:everything landed", "8:a hundred directions", "7:one thing at a time", "6:scattered", "4:priorities"],
    bridge: `Bhagavad Gita 2.41 contrasts one steady aim with a mind that splits into endless branches. Scatter is not a personality. It is what happens when nothing is allowed to be the one thing.`,
    practice: `Name one piece of {topic} and let the other branches wait outside that choice.`,
    takeaway: `Pick one branch. Let the rest wait.`,
    topicFallback: `the pile`,
  },
  "2.47": {
    reading: `karmany-evadhikaras te ma phaleshu kadachana |
ma karma-phala-hetur bhur ma te sango 'stv akarmani ||`,
    translation: `Your right is to action alone, never to its fruits. Do not let the fruit of action be your motive, and do not cling to inaction.`,
    themes: ["work", "attachment"],
    keywords: [
      "9:exam",
      "9:driving test",
      "8:drive test",
      "8:need to pass",
      "8:licence",
      "8:license",
      "8:vicroads",
      "8:good enough",
      "7:learner driver",
      "7:interview",
      "7:test",
      "7:manager",
      "7:the review",
      "6:change half",
      "6:performance",
      "5:credit",
      "5:recognition",
    ],
    bridge: `Bhagavad Gita 2.47 draws a clean line through a day like this. Your claim is on the doing, not on how the result comes back, and stepping away from the work is not the way out either.`,
    practice: `The next pass at {topic} only has to be honest. It does not have to secure how it will be received.`,
    takeaway: `Do the work that is yours, and let {topic} sit outside your worth.`,
    topicFallback: `the result`,
  },
  "2.48": {
    reading: `yoga-sthah kuru karmani sangam tyaktva dhananjaya |
siddhy-asiddhyoh samo bhutva samatvam yoga uchyate ||`,
    translation: `Established in yoga, do your actions, having given up attachment, Arjuna. Stay the same in success and in failure. Evenness is called yoga.`,
    themes: ["equanimity", "work"],
    keywords: ["7:urgently", "7:success and failure", "6:under pressure", "6:high stakes", "6:deadline", "6:performance", "5:interview", "5:shoulders"],
    bridge: `Bhagavad Gita 2.48 gives yoga a plain definition: evenness while you are still doing the work. Success and failure are both allowed to happen. Neither is allowed to take your footing.`,
    practice: `Keep your shoulders in the work of {topic}, and let the score arrive without moving your stance.`,
    takeaway: `Stay even while the work is still unfinished.`,
    topicFallback: `the work`,
  },
  "2.50": {
    reading: `buddhi-yukto jahatiha ubhe sukrita-dushkrite |
tasmad yogaya yujyasva yogah karmasu kaushalam ||`,
    translation: `One whose understanding is yoked lets go, here in this life, of both merit and sin. So join yourself to yoga. Yoga is skill in action.`,
    themes: ["work", "discipline"],
    keywords: ["5:skill in the work", "4:do it cleanly", "4:the craft"],
    bridge: `Bhagavad Gita 2.50 calls yoga skill in action. The point is not a dramatic vow. It is the quality of attention inside the work itself.`,
    practice: `Bring that skill to {topic}: one clean pass, without performing goodness or punishing a mistake.`,
    takeaway: `Skill is attention inside the action, not a performance around it.`,
    topicFallback: `the work`,
  },
  "2.56": {
    reading: `duhkheshv anudvigna-manah sukheshu vigata-sprihah |
vita-raga-bhaya-krodhah sthita-dhir munir uchyate ||`,
    translation: `One whose mind is unshaken in sorrows, who is free of craving in joys, and who has gone beyond attachment, fear, and anger: that one is called a sage of steady wisdom.`,
    themes: ["equanimity", "anxiety"],
    keywords: ["6:not shaken", "5:steady in the middle", "4:free of fear"],
    bridge: `Bhagavad Gita 2.56 describes a mind that can be in sorrow without being agitated, and in joy without grasping. Fear and anger are named as what fall away, not as what you must never feel.`,
    practice: `When {topic} surges, notice the agitation as separate from the fact. Steadiness here is a practice, not a mood you fake.`,
    takeaway: `Let the feeling be there without letting it shake the mind loose.`,
    topicFallback: `this`,
  },
  "2.62": {
    reading: `dhyayato vishayan pumsah sangas teshupajayate |
sangat sanjayate kamah kamat krodho 'bhijayate ||`,
    translation: `When a person dwells on objects of the senses, attachment to them is born. From attachment comes desire, and from desire anger is born.`,
    themes: ["anger"],
    keywords: ["7:kept replaying", "6:the more i think about it", "5:dwelling on", "4:cannot stop picturing"],
    bridge: `Bhagavad Gita 2.62 traces anger back one step. It often begins as dwelling: the mind stays on a scene until attachment, wanting, and then heat appear in that order.`,
    practice: `You do not have to win {topic} in your head tonight. Interrupt the replay once, and the chain has less to feed on.`,
    takeaway: `Anger often starts as a scene you keep replaying.`,
    topicFallback: `that scene`,
  },
  "2.63": {
    reading: `krodhad bhavati sammohah sammohat smriti-vibhramah |
smriti-bhramshad buddhi-nasho buddhi-nashat pranashyati ||`,
    translation: `From anger comes bewilderment; from bewilderment, a wandering of memory; from the break in memory, the ruin of understanding; and from that, a person is lost.`,
    themes: ["anger"],
    keywords: ["10:message i regret", "8:furious", "7:lost my temper", "6:so angry", "4:judgment"],
    bridge: `Bhagavad Gita 2.63 follows the heat one step past the feeling. Anger, in this verse, is the moment memory blurs and judgment starts to slip.`,
    practice: `Let {topic} cool before you trust the next sentence it wants you to send.`,
    takeaway: `Let {topic} cool before you trust what it tells you to say.`,
    topicFallback: `the heat`,
  },
  "2.64": {
    reading: `raga-dvesha-vimuktais tu vishayan indriyaish charan |
atma-vashyair vidheyatma prasadam adhigachchhati ||`,
    translation: `One who is self-governed, moving among the objects of the senses with senses under control and free of attraction and aversion, reaches purity of mind.`,
    themes: ["anger", "peace"],
    keywords: ["7:not taking the bait", "6:less reactive", "5:the bait"],
    bridge: `Bhagavad Gita 2.64 does not ask you to leave the world. It asks you to move through it without being yanked by attraction or aversion, and it says clarity is what follows.`,
    practice: `You can meet {topic} and still decline the bait. The clarity the verse names is on the far side of that refusal.`,
    takeaway: `Meet the moment, and leave the bait where it is.`,
    topicFallback: `this`,
  },
  "2.65": {
    reading: `prasade sarva-duhkhanam hanir asyopajayate |
prasanna-chetaso hy ashu buddhih paryavatishthate ||`,
    translation: `In that purity of mind, all sorrows come to an end, and the understanding of one whose mind is pure soon becomes firmly settled.`,
    themes: ["peace"],
    keywords: ["5:mind cleared", "4:after the tears", "4:a clear head"],
    bridge: `Bhagavad Gita 2.65 says sorrow loosens when the mind actually clears, and that a clear mind steadies quickly. It is a sequence, not a command to cheer up.`,
    practice: `Do not demand a conclusion about {topic} while the mind is still muddy. Steadiness arrives after the clearing, not before.`,
    takeaway: `Let the mind become clear and pure before you decide what the day meant.`,
    topicFallback: `this`,
  },
  "2.70": {
    reading: `apuryamanam achala-pratishtham
samudram apah pravishanti yadvat |
tadvat kama yam pravishanti sarve
sa shantim apnoti na kama-kami ||`,
    translation: `As rivers flow into the ocean, which stays full and unmoved, so all desires flow into the person who stays unmoved. That person finds peace, not the one who keeps desiring.`,
    themes: ["peace", "attachment"],
    keywords: ["6:everyone wants something", "5:pulled in every direction", "4:chasing"],
    bridge: `Bhagavad Gita 2.70 pictures an ocean that keeps receiving rivers and does not lose its level. Peace here is not an empty life. It is a life that can be entered without being tipped.`,
    practice: `Let {topic} arrive like water into a wide place, instead of something you have to chase or dam.`,
    takeaway: `You can let the day flow in without being tipped over.`,
    topicFallback: `what people want`,
  },
  "2.71": {
    reading: `vihaya kaman yah sarvan pumamsh charati nihsprihah |
nirmamo nirahankarah sa shantim adhigachchhati ||`,
    translation: `The person who walks on, having left all desires, free of craving, free of "mine," and free of "I," reaches peace.`,
    themes: ["peace"],
    keywords: ["7:at dusk", "6:wanting less", "5:done wanting", "4:without needing it"],
    bridge: `Bhagavad Gita 2.71 ties peace to a way of walking through the world: less craving, less "mine," less need to be the center of the hour.`,
    practice: `For the rest of today, let {topic} be something you can set down. Peace in this verse is what remains when the grip loosens.`,
    takeaway: `Peace begins where the grip on {topic} loosens.`,
    topicFallback: `the day`,
  },
  "3.8": {
    reading: `niyatam kuru karma tvam karma jyayo hy akarmanah |
sharira-yatrapi cha te na prasidhyed akarmanah ||`,
    translation: `Do the action that is yours to do. Action is better than inaction. Even keeping the body going cannot be done by refusing to act.`,
    themes: ["overwhelm", "work"],
    keywords: ["10:where to start", "8:too much on the list", "7:doing nothing", "5:keep doing nothing"],
    bridge: `Bhagavad Gita 3.8 is blunt about paralysis. The verse prefers an imperfect next action to the dignity of doing nothing, because even a body cannot be maintained by refusal.`,
    practice: `Choose the smallest real piece of {topic} and do that. Starting is the counsel, not finishing the whole list.`,
    takeaway: `Do the next real thing. Inaction will not carry the day.`,
    topicFallback: `the list`,
  },
  "3.19": {
    reading: `tasmad asaktah satatam karyam karma samachara |
asakto hy acharan karma param apnoti purushah ||`,
    translation: `Therefore, unattached, always do the work that ought to be done. Doing work without attachment, a person reaches the highest.`,
    themes: ["work"],
    keywords: ["6:without clinging", "5:have to get it done", "4:unattached"],
    bridge: `Bhagavad Gita 3.19 keeps the duty and drops the clinging. The work remains. The knot around the result does not have to.`,
    practice: `Do {topic} as work that is simply due, not as a referendum on you.`,
    takeaway: `The work is due. The clinging is optional.`,
    topicFallback: `the work`,
  },
  "3.27": {
    reading: `prakriteh kriyamanani gunaih karmani sarvashah |
ahankara-vimudhatma kartaham iti manyate ||`,
    translation: `Actions are performed, everywhere, by the qualities of nature. A self bewildered by ego thinks, "I am the doer."`,
    themes: ["ego"],
    keywords: ["8:if i do not do it no one will", "7:i am the only one", "6:all on me"],
    bridge: `Bhagavad Gita 3.27 loosens the sentence "I am the only one who can do this." The verse says actions move through the qualities of nature, and the ego merely claims the credit and the burden.`,
    practice: `You can still do {topic}. You do not have to believe the story that the whole of it rests on your shoulders alone.`,
    takeaway: `You can act without believing you are the only one holding it up.`,
    topicFallback: `this`,
  },
  "3.30": {
    reading: `mayi sarvani karmani sannyasyadhyatma-chetasa |
nirashir nirmamo bhutva yudhyasva vigata-jvarah ||`,
    translation: `With a discerning mind, offer all your actions to me. Free of desire, free of the sense of 'mine', and free of inner fever, fight.`,
    themes: ["work", "ego"],
    keywords: ["6:not mine to finish", "5:lay it down", "4:the fever of it"],
    bridge: `Bhagavad Gita 3.30 tells you to act with the fever taken out: no private claim, no anxious hope riding on the outcome. The fight remains. The temperature drops.`,
    practice: `Do what {topic} actually requires, and leave the fever of owning it at the door.`,
    takeaway: `Do the work with the fever taken out of it.`,
    topicFallback: `the work`,
  },
  "3.35": {
    reading: `shreyan sva-dharmo vigunah para-dharmat sv-anushthitat |
sva-dharme nidhanam shreyah para-dharmo bhayavahah ||`,
    translation: `Your own dharma, even with its shortcomings, is better than another's dharma done well. Even death while following your own dharma is better. Another's dharma is full of fear.`,
    themes: ["decisions", "self-doubt"],
    keywords: ["10:friend's career", "8:comparing my path", "6:what they are doing", "5:someone else's path"],
    bridge: `Bhagavad Gita 3.35 is the verse for comparison. An imperfect life that is actually yours is safer, it says, than a polished life copied from someone else.`,
    practice: `Let {topic} be measured against your own work, not against a path that was never going to fit.`,
    takeaway: `An imperfect path that is yours beats a perfect one that is not.`,
    topicFallback: `their path`,
  },
  "3.37": {
    reading: `kama esha krodha esha rajo-guna-samudbhavah |
mahashano maha-papma viddhy enam iha vairinam ||`,
    translation: `It is desire, it is anger, born of the quality of passion. It devours everything and is greatly sinful. Know it as the enemy here.`,
    themes: ["anger"],
    keywords: ["6:jealous", "5:envy", "5:it is desire"],
    bridge: `Bhagavad Gita 3.37 refuses to romanticise the heat. Desire and anger are named as one force, born of restlessness, and as the thing that eats a person from the inside.`,
    practice: `When {topic} feels righteous, check whether it is actually hunger. The verse asks you to recognise the enemy before you feed it.`,
    takeaway: `Name the hunger before you call it a reason.`,
    topicFallback: `this heat`,
  },
  "4.7": {
    reading: `yada yada hi dharmasya glanir bhavati bharata |
abhyutthanam adharmasya tadatmanam srijamy aham ||`,
    translation: `Whenever dharma fades, Arjuna, and its opposite rises, then I send myself forth.`,
    themes: ["hope"],
    keywords: ["7:things fall apart", "5:the world is unjust", "4:everything is breaking"],
    bridge: `Bhagavad Gita 4.7 is spoken into a time when the right order of things is failing. The verse does not say the collapse is imaginary. It says the collapse is exactly when help takes form.`,
    practice: `You do not have to pretend {topic} is fine. You also do not have to believe that decline is the last word.`,
    takeaway: `A failing day is not the last word of the story.`,
    topicFallback: `this decline`,
  },
  "4.8": {
    reading: `paritranaya sadhunam vinashaya cha dushkritam |
dharma-samsthapanarthaya sambhavami yuge yuge ||`,
    translation: `To protect the good, to destroy evildoers, and to establish dharma, I am born from age to age.`,
    themes: ["hope"],
    keywords: ["5:someone has to help", "4:protect the good"],
    bridge: `Bhagavad Gita 4.8 gives the reason for showing up: to protect what is good, to stop what harms, and to set things right again. It is a verse about purpose inside a damaged time.`,
    practice: `If {topic} feels too large, ask the smaller question this verse implies: what, here, still deserves protecting?`,
    takeaway: `Look for what still deserves protecting, and stand near that.`,
    topicFallback: `this`,
  },
  "4.10": {
    reading: `vita-raga-bhaya-krodha man-maya mam upashritah |
bahavo jnana-tapasa puta mad-bhavam agatah ||`,
    translation: `Free of attachment, fear, and anger, filled with me and taking refuge in me, many have been purified by the austerity of knowledge and have come to my state.`,
    themes: ["fear"],
    keywords: ["10:diagnosis", "8:i am afraid", "7:scared of", "7:terrified"],
    bridge: `Bhagavad Gita 4.10 puts fear in a list with attachment and anger, and then says many people have walked out of that list by taking refuge. It does not say the fear was silly.`,
    practice: `You can be afraid about {topic} and still place the weight of it somewhere larger than your own chest.`,
    takeaway: `Fear can be named, and it does not have to be the place you live.`,
    topicFallback: `what frightens you`,
  },
  "4.39": {
    reading: `shraddhavaml labhate jnanam tat-parah samyatendriyah |
jnanam labdhva param shantim achirenadhigachchhati ||`,
    translation: `A person of faith attains knowledge, devoted to it and with the senses held in check. Having attained knowledge, they soon reach the highest peace.`,
    themes: ["self-doubt", "peace"],
    keywords: ["6:if i could trust", "5:i want to trust", "3:a little faith"],
    bridge: `Bhagavad Gita 4.39 ties peace to trust plus a gathered mind. Knowledge here is not more information. It is what arrives when you stay with the practice instead of scattering.`,
    practice: `Give {topic} a little trust and a little less scrolling of possibilities. The verse says peace comes soon after that, not after certainty.`,
    takeaway: `Trust the next step before you demand the whole map.`,
    topicFallback: `this`,
  },
  "5.10": {
    reading: `brahmany adhaya karmani sangam tyaktva karoti yah |
lipyate na sa papena padma-patram ivambhasa ||`,
    translation: `One who acts, offering all actions to Brahman and letting go of attachment, is not touched by sin, just as a lotus leaf is not touched by water.`,
    themes: ["work", "equanimity"],
    keywords: ["6:not stained", "5:untouched by the outcome", "4:like a lotus"],
    bridge: `Bhagavad Gita 5.10 offers the lotus leaf: the water is real, the work is real, and still the leaf does not keep the stain. Attachment is what would have soaked in.`,
    practice: `Do {topic}, then let the residue run off. You were never asked to be untouched by effort, only unstained by clinging.`,
    takeaway: `Do the work, and let the water run off the leaf.`,
    topicFallback: `the work`,
  },
  "5.23": {
    reading: `shaknotihaiva yah sodhum prak sharira-vimokshanat |
kama-krodhodbhavam vegam sa yuktah sa sukhi narah ||`,
    translation: `One who can bear the surge born of desire and anger here in this life, before leaving the body, is yoked, and that person is happy.`,
    themes: ["anger", "discipline"],
    keywords: ["6:did not send", "6:the urge to snap", "5:held it in", "4:the surge"],
    bridge: `Bhagavad Gita 5.23 locates happiness in a very practical power: the ability to bear the surge of desire or anger before it becomes an action. The victory is in this life, not after it.`,
    practice: `The surge around {topic} can crest without becoming a message or a scene. Bearing it is the yoga the verse is pointing at.`,
    takeaway: `Let the surge crest without turning it into an action.`,
    topicFallback: `this`,
  },
  "5.29": {
    reading: `bhoktaram yajna-tapasam sarva-loka-maheshvaram |
suhridam sarva-bhutanam jnatva mam shantim richchhati ||`,
    translation: `Knowing me as the enjoyer of sacrifice and austerity, the great lord of all worlds, and the friend of every being, one reaches peace.`,
    themes: ["peace", "relationships"],
    keywords: ["5:not alone in this", "4:a friend to all"],
    bridge: `Bhagavad Gita 5.29 ends on friendship. Peace comes from knowing the divine as the friend of every being, including the people in your day, and you.`,
    practice: `Hold {topic} inside that larger friendship for a moment. You are not managing the world alone.`,
    takeaway: `You are not the only one keeping the world from tipping.`,
    topicFallback: `this`,
  },
  "6.5": {
    reading: `uddhared atmanatmanam natmanam avasadayet |
atmaiva hy atmano bandhur atmaiva ripur atmanah ||`,
    translation: `Lift yourself by yourself. Do not let yourself sink. You alone are your friend, and you alone are your enemy.`,
    themes: ["self-doubt"],
    keywords: ["10:fraud", "10:impostor", "10:imposter", "8:everyone else seems", "7:doubt myself", "7:not cut out", "6:beginner", "5:learner", "5:not ready", "5:performance anxiety"],
    bridge: `Bhagavad Gita 6.5 puts both the rescue and the harm inside you. The verse does not flatter. It says you can lift yourself, and you can also be the one who pushes you under.`,
    practice: `About {topic}, refuse the voice that calls you a fraud for one day, and do the lifting action that voice is trying to cancel.`,
    takeaway: `Do not side with the voice that is trying to sink you.`,
    topicFallback: `this`,
  },
  "6.6": {
    reading: `bandhur atmatmanas tasya yenatmaivatmana jitah |
anatmanas tu shatrutve vartetatmaiva shatru-vat ||`,
    translation: `The self is a friend to the self of one who has mastered the self. For one who has not, the self behaves as an enemy.`,
    themes: ["self-doubt"],
    keywords: ["10:my own worst enemy", "7:i sabotage", "6:against myself"],
    bridge: `Bhagavad Gita 6.6 explains the previous line. When you are not on your own side, the mind does not stay neutral. It starts working against you.`,
    practice: `Notice where {topic} has you arguing against your own next step. Friendship with yourself is the mastery this verse means.`,
    takeaway: `Stop recruiting yourself as the opponent.`,
    topicFallback: `this`,
  },
  "6.16": {
    reading: `naty-ashnatas tu yogo 'sti na chaikantam anashnatah |
na chati-svapna-shilasya jagrato naiva charjuna ||`,
    translation: `Arjuna, yoga does not come to someone who overeats or who fasts too far, nor to someone who oversleeps or who stays awake too long.`,
    themes: ["discipline"],
    keywords: ["6:no sleep and too much", "5:have not eaten", "4:too much coffee", "4:binge"],
    bridge: `Bhagavad Gita 6.16 refuses both extremes. Too much and too little of food, sleep, or waking are the same obstacle. The verse is about a body that can actually practice.`,
    practice: `Before you renovate {topic}, check the plain things: food, sleep, and the hour you are asking your mind to be wise.`,
    takeaway: `A steady day needs a fed, rested body. Extremes can wait.`,
    topicFallback: `the day`,
  },
  "6.17": {
    reading: `yuktahara-viharasya yukta-cheshtasya karmasu |
yukta-svapnavabodhasya yogo bhavati duhkha-ha ||`,
    translation: `For one who is measured in food and in movement, measured in effort at work, and measured in sleep and waking, yoga becomes the end of sorrow.`,
    themes: ["discipline", "overwhelm"],
    keywords: ["7:out of balance", "6:burnout", "6:went for a run", "5:real energy", "5:sleep and work"],
    bridge: `Bhagavad Gita 6.17 names measure as the thing that ends sorrow: food, movement, effort, sleep, and waking held in proportion. It is a verse against both collapse and overdrive.`,
    practice: `Let {topic} take a measured share of you today, not the whole of your sleep and your evening.`,
    takeaway: `Give the day a measured share of you, not all of you.`,
    topicFallback: `the work`,
  },
  "6.19": {
    reading: `yatha dipo nivata-stho nengate sopama smrita |
yogino yata-chittasya yunjato yogam atmanah ||`,
    translation: `A lamp in a windless place does not flicker. That is the image used for the yogi whose mind is held steady in the practice of the yoga of the self.`,
    themes: ["peace"],
    keywords: ["10:nothing is wrong", "6:peaceful and steady", "6:contentment", "5:quiet contentment", "4:tea", "4:flickering", "4:at ease"],
    bridge: `Bhagavad Gita 6.19 does not ask for a dramatic silence. It offers a lamp that is simply out of the wind. Steadiness looks like that: a small flame that is not being blown about.`,
    practice: `Protect a windless few minutes around {topic}. The practice is sheltering the flame, not forcing a bigger light.`,
    takeaway: `Find one windless minute, and let the flame stand.`,
    topicFallback: `this quiet`,
  },
  "6.26": {
    reading: `yato yato nishcharati manash chanchalam asthiram |
tatas tato niyamyaitad atmany eva vasham nayet ||`,
    translation: `Wherever the restless, unsteady mind wanders, draw it back from there and settle it in the Self alone.`,
    themes: ["anxiety"],
    keywords: ["10:mind racing", "8:3am", "8:3 am", "7:cannot sleep", "6:have not done", "6:what ifs", "5:woke up at"],
    bridge: `Bhagavad Gita 6.26 assumes the mind will wander. The practice is not a mind that never leaves. It is the gentle, repeated act of bringing it back from wherever it ran.`,
    practice: `When the mind runs toward {topic}, walk it back once, without a speech. Once is the whole instruction.`,
    takeaway: `When the mind runs to {topic}, bring it back once, gently.`,
    topicFallback: `what is unfinished`,
  },
  "6.32": {
    reading: `atmaupamyena sarvatra samam pashyati yo 'rjuna |
sukham va yadi va duhkham sa yogi paramo matah ||`,
    translation: `Arjuna, the yogi who sees with an equal eye everywhere, by likeness with oneself, in joy or in sorrow, is considered the highest.`,
    themes: ["relationships"],
    keywords: ["6:their side", "6:how they feel", "5:put myself in"],
    bridge: `Bhagavad Gita 6.32 measures wisdom by a simple comparison: their joy and sorrow are like yours. The highest yoga here is not distance. It is accurate fellow-feeling.`,
    practice: `Before you close the case on {topic}, stand for a moment where the other person is standing. The verse says that likeness is the yoga.`,
    takeaway: `Their joy and their hurt are made of the same stuff as yours.`,
    topicFallback: `them`,
  },
  "6.35": {
    reading: `asamshayam maha-baho mano durnigraham chalam |
abhyasena tu kaunteya vairagyena cha grihyate ||`,
    translation: `Without doubt, mighty-armed one, the mind is hard to grasp and restless. But by practice, and by letting go, it is held, Arjuna.`,
    themes: ["discipline", "anxiety"],
    keywords: ["10:day three", "8:keep breaking", "6:habit", "5:discipline", "4:cannot focus"],
    bridge: `Bhagavad Gita 6.35 agrees with you that the mind is hard to hold. It does not offer a trick. It offers practice, repeated, and a loosening of the grip that makes practice frantic.`,
    practice: `{topic} will not be settled by one clean day. Come back on the day it breaks. That return is the method.`,
    takeaway: `The mind is restless. Returning to {topic} is the practice.`,
    topicFallback: `the practice`,
  },
  "9.22": {
    reading: `ananyash chintayanto mam ye janah paryupasate |
tesham nityabhiyuktanam yoga-kshemam vahamy aham ||`,
    translation: `Those who worship me, thinking of me with no other aim and always devoted: I carry what they lack, and I preserve what they have.`,
    themes: ["fear", "anxiety"],
    keywords: ["10:invoice", "7:cannot afford", "6:money", "6:rent", "6:bills", "5:provide for"],
    bridge: `Bhagavad Gita 9.22 is about provision. Yoga and kshema, in this verse, mean carrying what is missing and guarding what is already there. The promise is not a fortune. It is that you are not the only one holding the account.`,
    practice: `Name what is actually short in {topic}, and also what is still intact. The verse says both are carried: the gap and the keeping.`,
    takeaway: `You are not the only one carrying what is missing.`,
    topicFallback: `the bills`,
  },
  "9.26": {
    reading: `patram pushpam phalam toyam yo me bhaktya prayachchhati |
tad aham bhakty-upahritam ashnami prayatatmanah ||`,
    translation: `A leaf, a flower, a fruit, or water: whoever offers it to me with love, I gladly partake of that loving gift from one whose heart is given to me.`,
    themes: ["gratitude"],
    keywords: ["10:evening walk", "8:quiet and good", "6:mango", "5:small thing", "5:last piece", "4:grateful"],
    bridge: `Bhagavad Gita 9.26 makes the smallest sincere thing enough: a leaf, a flower, water. What is accepted is not the size of the offering. It is the heart it was carried in.`,
    practice: `Keep {topic}. You do not have to turn it into a lesson. A small good thing, honestly noticed, is already complete.`,
    takeaway: `Keep {topic}. A small sincere thing is already enough.`,
    topicFallback: `the small good thing`,
  },
  "9.27": {
    reading: `yat karoshi yad ashnasi yaj juhoshi dadasi yat |
yat tapasyasi kaunteya tat kurushva mad-arpanam ||`,
    translation: `Whatever you do, whatever you eat, whatever you offer, whatever you give, whatever austerity you take up, Arjuna, make it an offering to me.`,
    themes: ["gratitude", "work"],
    keywords: ["8:offer my work", "5:dedicate the day", "4:as an offering"],
    bridge: `Bhagavad Gita 9.27 folds ordinary acts like working, eating, and giving into one gesture: offer it. Nothing in the day is too plain to be placed somewhere other than your own anxiety.`,
    practice: `Let the next hour of {topic} be offered rather than clutched. The action stays the same. The owner of the result changes.`,
    takeaway: `Do the next hour as an offering, not as a test you must pass.`,
    topicFallback: `the work`,
  },
  "12.13": {
    reading: `adveshta sarva-bhutanam maitrah karuna eva cha |
nirmamo nirahankarah sama-duhkha-sukhah kshami ||`,
    translation: `Dear to me is the one who bears ill will toward no being, who is friendly and compassionate, free of 'mine' and of ego, even-minded in pain and pleasure, and forgiving.`,
    themes: ["relationships"],
    keywords: ["10:snapped at each other", "6:let it go", "6:how easy we", "5:used to be", "5:my wife", "5:my husband", "4:each other"],
    bridge: `Bhagavad Gita 12.13 describes a person who is friendly and compassionate without needing to be above the quarrel. Patience here sits next to honesty, not instead of it.`,
    practice: `You do not have to win {topic}. You only have to be the one who can stay kind inside it.`,
    takeaway: `You do not have to win {topic}. Stay kind inside it.`,
    topicFallback: `the moment between you`,
  },
  "12.14": {
    reading: `santushtah satatam yogi yatatma dridha-nishchayah |
mayy arpita-mano-buddhir yo mad-bhaktah sa me priyah ||`,
    translation: `The yogi who is always content, self-controlled, firm in resolve, with mind and understanding offered to me: that devotee is dear to me.`,
    themes: ["peace", "gratitude"],
    keywords: ["7:contentment", "6:i have enough", "6:family", "5:content", "5:grateful", "5:i love", "4:enough as it is", "4:closeness"],
    bridge: `Bhagavad Gita 12.14 pairs contentment with a firm mind. It is not drift. It is a settled "this is enough" that still knows what it is devoted to.`,
    practice: `Let {topic} be enough for this hour, without abandoning the resolve underneath it.`,
    takeaway: `Enough, for this hour, is a kind of strength.`,
    topicFallback: `this hour`,
  },
  "12.15": {
    reading: `yasman nodvijate loko lokan nodvijate cha yah |
harshamarsha-bhayodvegair mukto yah sa cha me priyah ||`,
    translation: `One whom the world does not trouble, and who does not trouble the world, who is free of elation, resentment, fear, and anxiety, is dear to me.`,
    themes: ["relationships", "anxiety"],
    keywords: ["8:walking on eggshells", "6:their mood", "5:agitated by them"],
    bridge: `Bhagavad Gita 12.15 is about a two-way quiet: you do not throw the room into alarm, and the room does not get to throw you. Freedom here is from agitation, not from love.`,
    practice: `Around {topic}, aim to be unsurprising to the room and unhooked from its weather. That is the dearness the verse describes.`,
    takeaway: `Do not throw the room into alarm, and do not let it throw you.`,
    topicFallback: `them`,
  },
  "14.24": {
    reading: `sama-duhkha-sukhah sva-sthah sama-loshtashma-kanchanah |
tulya-priyapriyo dhiras tulya-nindatma-samstutih ||`,
    translation: `The same in sorrow and joy, established in the self, seeing a clod, a stone, and gold as alike, equal toward the dear and the unwelcome, steady, the same in blame and in praise.`,
    themes: ["equanimity"],
    keywords: ["10:praise and blame", "5:they criticised", "5:they criticized", "4:applause"],
    bridge: `Bhagavad Gita 14.24 puts praise and blame on the same shelf, along with gold and a clod of earth. The verse is not numbness. It is a self that is not for sale to the last opinion.`,
    practice: `Hear {topic}, and do not renovate yourself to match it before the hour is over.`,
    takeaway: `Hear the praise or the blame, and do not sell yourself to it.`,
    topicFallback: `what they said`,
  },
  "16.21": {
    reading: `tri-vidham narakasyedam dvaram nashanam atmanah |
kamah krodhas tatha lobhas tasmad etat trayam tyajet ||`,
    translation: `Threefold is this gate of ruin, which destroys the self: desire, anger, and greed. Therefore let these three be given up.`,
    themes: ["anger"],
    keywords: ["6:greed", "5:cannot stop wanting", "4:the three of them"],
    bridge: `Bhagavad Gita 16.21 names three doors that ruin a person: wanting, anger, and greed. They are not moods to be ashamed of. They are gates, and a gate can be left unentered.`,
    practice: `If {topic} is one of those three today, you do not have to become pure. You only have to decline the doorway once.`,
    takeaway: `Wanting, anger, and greed are doors. You can leave one shut.`,
    topicFallback: `this pull`,
  },
  "18.37": {
    reading: `yat tad agre visham iva pariname 'mritopamam |
tat sukham sattvikam proktam atma-buddhi-prasada-jam ||`,
    translation: `The happiness that feels like poison at first and like nectar in the end, born of the serenity of an understanding turned toward the Self, is called sattvic happiness.`,
    themes: ["discipline", "peace"],
    keywords: ["7:hard at first", "6:worth it later", "5:bitter at the start"],
    bridge: `Bhagavad Gita 18.37 distinguishes a happiness that tastes bitter at the start and sweet later. It comes from a clear mind, not from a quick reward.`,
    practice: `If {topic} is unpleasant in the first minutes, do not take that taste as the verdict. This verse says the nectar is in the ripening.`,
    takeaway: `The right thing may taste bitter first. Wait for the ripening.`,
    topicFallback: `this effort`,
  },
  "18.47": {
    reading: `shreyan sva-dharmo vigunah para-dharmat sv-anushthitat |
svabhava-niyatam karma kurvan napnoti kilbisham ||`,
    translation: `Better is one's own dharma, though imperfect, than another's done well. Doing the work set by one's own nature, a person incurs no sin.`,
    themes: ["decisions", "work"],
    keywords: ["6:imperfect at it", "5:my own work", "4:not their job"],
    bridge: `Bhagavad Gita 18.47 repeats a hard mercy: your own work, done with its flaws, is cleaner than someone else's work performed beautifully. Fault does not come from being unfinished at what is yours.`,
    practice: `Stay with {topic} even while you are imperfect at it. The verse says that is not a fault.`,
    takeaway: `Your own imperfect work is cleaner than a borrowed excellence.`,
    topicFallback: `your own work`,
  },
  "18.48": {
    reading: `saha-jam karma kaunteya sa-dosham api na tyajet |
sarvarambha hi doshena dhumenagnir ivavritah ||`,
    translation: `One should not give up the work born with oneself, Arjuna, even if it has a flaw. Every undertaking is covered by some flaw, as fire is covered by smoke.`,
    themes: ["self-doubt", "work"],
    keywords: ["7:every attempt has a flaw", "6:give up on my work", "4:flawed"],
    bridge: `Bhagavad Gita 18.48 uses smoke on a fire. Every real undertaking has a flaw around it. The flaw is not a reason to put the fire out.`,
    practice: `Do not abandon {topic} because you can see the smoke. The verse says the smoke is how fire looks.`,
    takeaway: `Every real effort has smoke around it. Keep the fire.`,
    topicFallback: `the work`,
  },
  "18.61": {
    reading: `ishvarah sarva-bhutanam hrid-deshe 'rjuna tishthati |
bhramayan sarva-bhutani yantrarudhani mayaya ||`,
    translation: `The Lord dwells in the heart of every being, Arjuna, turning all beings as if they were mounted on a machine, by his maya.`,
    themes: ["ego", "anxiety"],
    keywords: ["8:cannot control everything", "8:not the sole controller", "4:like a machine"],
    bridge: `Bhagavad Gita 18.61 is a hard comfort: you are not the sole turner of events. Something sits in the heart of every being, and the day is not a machine you alone are driving.`,
    practice: `Do your part of {topic}, and release the fiction that every gear is yours to turn.`,
    takeaway: `Do your part. You are not the only one turning the wheel.`,
    topicFallback: `the outcome`,
  },
  "18.62": {
    reading: `tam eva sharanam gachchha sarva-bhavena bharata |
tat-prasadat param shantim sthanam prapsyasi shashvatam ||`,
    translation: `Go to that one alone for refuge with your whole being, Arjuna. By that grace you will reach the highest peace, an everlasting place.`,
    themes: ["fear", "peace"],
    keywords: ["7:i need refuge", "6:hand it over", "4:when i pray"],
    bridge: `Bhagavad Gita 18.62 asks for refuge with the whole of you, not a partial bargain. The peace it names arrives as grace, which means it is received, not manufactured.`,
    practice: `Hand {topic} over for this hour, with the whole of your attention, and stop negotiating the terms of the peace.`,
    takeaway: `Hand the hour over. Peace here is received, not forced.`,
    topicFallback: `this`,
  },
  "18.63": {
    reading: `iti te jnanam akhyatam guhyad guhyataram maya |
vimrishyaitad asheshena yathechchhasi tatha kuru ||`,
    translation: `Thus I have explained to you the knowledge more secret than what is secret. Reflect on it fully, and then do as you wish.`,
    themes: ["decisions"],
    keywords: ["10:think it through", "8:turning the decision", "8:waiting for certainty", "5:then choose"],
    bridge: `Bhagavad Gita 18.63 is Krishna stepping back. After all the teaching, the verse says: reflect completely, and then do as you yourself wish. The choice is returned to you.`,
    practice: `Give {topic} a full reflection, and then choose. Waiting for a feeling of certainty is not what the verse asked for.`,
    takeaway: `Think it through, then choose. The choice is yours.`,
    topicFallback: `the choice`,
  },
  "18.66": {
    reading: `sarva-dharman parityajya mam ekam sharanam vraja |
aham tva sarva-papebhyo mokshayishyami ma shuchah ||`,
    translation: `Let go of every other support of dharma and come to me alone for refuge. I will free you from all sins. Do not grieve.`,
    themes: ["fear", "overwhelm"],
    keywords: ["8:cannot carry", "6:i give up holding", "5:too many duties", "4:do not grieve"],
    bridge: `Bhagavad Gita 18.66 is the verse for a person who cannot carry every duty at once. It offers a single refuge, and it ends with a plain sentence: do not grieve.`,
    practice: `Set the pile of {topic} down long enough to take one refuge, not fifty plans. The last word of the verse is about grief, not productivity.`,
    takeaway: `You do not have to carry every duty at once. Do not grieve.`,
    topicFallback: `all of it`,
  },
  "18.78": {
    reading: `yatra yogeshvarah krishno yatra partho dhanur-dharah |
tatra shrir vijayo bhutir dhruva nitir matir mama ||`,
    translation: `Where Krishna is, the lord of yoga, and where Arjuna the archer stands, there are fortune, victory, well-being, and steady rightness. That is my conviction.`,
    themes: ["hope"],
    keywords: ["8:we can do this together", "6:not alone in it", "6:a small hope", "5:kinder than"],
    bridge: `Sanjaya's closing line in Bhagavad Gita 18.78 is a conviction, not a guarantee of ease. Where wisdom and a person willing to act are both present, he says, fortune and a steady rightness follow.`,
    practice: `You do not have to feel victorious about {topic}. Stand where you can act, and let the verse's conviction be larger than your mood.`,
    takeaway: `Where you are willing to act, the day is not finished.`,
    topicFallback: `this`,
  },
};
