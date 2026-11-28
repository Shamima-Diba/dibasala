/**
 * Static, offline dibashala content: speaking scenarios (ids must match the
 * edge function's SCENARIOS map) and listening / read-aloud drills.
 *
 * Listening is Bangladesh's weakest English skill (EF EPI 2025: 472 vs 529
 * reading), and SSC never tests it, so school rarely trains it. These drills
 * use the device's text-to-speech, so they cost zero data and work offline.
 */

export type Scenario = { id: string; title_bn: string; title_en: string; opener: string; ssc_link_bn: string }

export const SCENARIOS: Scenario[] = [
  { id: 'self_intro', title_bn: 'নিজের পরিচয়', title_en: 'Introduce yourself', opener: "Hi! I'm your new classmate. What's your name, and where are you from?", ssc_link_bn: 'Dialogue: নতুন বন্ধুর সঙ্গে পরিচয়' },
  { id: 'school_life', title_bn: 'স্কুলজীবন', title_en: 'School life', opener: 'Hello! How was school today? Which subject do you like most?', ssc_link_bn: 'Dialogue: পরীক্ষার প্রস্তুতি নিয়ে দুই বন্ধু' },
  { id: 'market', title_bn: 'বাজারে কেনাকাটা', title_en: 'At the bazar', opener: 'Good morning! Welcome to my shop. What would you like to buy today?', ssc_link_bn: 'Dialogue: দোকানদার ও ক্রেতা' },
  { id: 'doctor', title_bn: 'ডাক্তারের কাছে', title_en: 'At the doctor', opener: 'Hello, please sit down. What is the problem? How are you feeling?', ssc_link_bn: 'Dialogue: রোগী ও ডাক্তার' },
  { id: 'directions', title_bn: 'পথ দেখানো', title_en: 'Giving directions', opener: "Excuse me! I'm a tourist. Could you tell me how to get to the bus stand?", ssc_link_bn: 'Dialogue: বিদেশি পর্যটককে পথ দেখানো' },
  { id: 'future_plan', title_bn: 'জীবনের লক্ষ্য', title_en: 'Aim in life', opener: 'Your SSC exam is coming soon. What do you want to study after SSC?', ssc_link_bn: 'Dialogue/Composition: Aim in life' },
  { id: 'environment', title_bn: 'পরিবেশ', title_en: 'Environment', opener: 'There was a flood in many districts this year. How did it affect your area?', ssc_link_bn: 'Paragraph/Composition: Flood, Tree plantation' },
  { id: 'digital_bd', title_bn: 'প্রযুক্তি ও ইন্টারনেট', title_en: 'Technology', opener: 'Do you use a mobile phone for study? How does it help you?', ssc_link_bn: 'Composition: Digital Bangladesh / Mobile phone' },
  { id: 'interview', title_bn: 'বৃত্তির সাক্ষাৎকার', title_en: 'Scholarship interview', opener: 'Welcome to the scholarship interview. Please tell me about yourself.', ssc_link_bn: 'Letter/Application: বৃত্তির আবেদন' },
  { id: 'free_talk', title_bn: 'যা খুশি কথা', title_en: 'Free talk', opener: "Hi! Let's practise English. What would you like to talk about today?", ssc_link_bn: 'যেকোনো Dialogue লেখার অনুশীলন' },
]

export type Drill = { id: string; level: 'A1' | 'A2' | 'B1'; text: string; bn: string }

export const DRILLS: Drill[] = [
  { id: 'a1-1', level: 'A1', text: 'My name is Rahim and I live in a village.', bn: 'আমার নাম রহিম এবং আমি একটি গ্রামে থাকি।' },
  { id: 'a1-2', level: 'A1', text: 'I go to school every day.', bn: 'আমি প্রতিদিন স্কুলে যাই।' },
  { id: 'a1-3', level: 'A1', text: 'My mother cooks rice and fish.', bn: 'আমার মা ভাত ও মাছ রান্না করেন।' },
  { id: 'a1-4', level: 'A1', text: 'It is raining today.', bn: 'আজ বৃষ্টি হচ্ছে।' },
  { id: 'a1-5', level: 'A1', text: 'I have two brothers and one sister.', bn: 'আমার দুই ভাই ও এক বোন আছে।' },
  { id: 'a1-6', level: 'A1', text: 'Please open the window.', bn: 'অনুগ্রহ করে জানালাটা খোলো।' },
  { id: 'a1-7', level: 'A1', text: 'The river is near our house.', bn: 'নদীটি আমাদের বাড়ির কাছে।' },
  { id: 'a1-8', level: 'A1', text: 'I like to play football.', bn: 'আমি ফুটবল খেলতে পছন্দ করি।' },
  { id: 'a2-1', level: 'A2', text: 'I usually wake up at six and help my father.', bn: 'আমি সাধারণত ছয়টায় উঠি এবং বাবাকে সাহায্য করি।' },
  { id: 'a2-2', level: 'A2', text: 'Our school has a big field and a small library.', bn: 'আমাদের স্কুলে একটি বড় মাঠ ও ছোট লাইব্রেরি আছে।' },
  { id: 'a2-3', level: 'A2', text: 'Could you tell me the way to the bus stand?', bn: 'বাসস্ট্যান্ডে যাওয়ার পথটা বলবেন?' },
  { id: 'a2-4', level: 'A2', text: 'I did not go to school yesterday because I was ill.', bn: 'গতকাল অসুস্থ ছিলাম বলে স্কুলে যাইনি।' },
  { id: 'a2-5', level: 'A2', text: 'How much does one kilo of potatoes cost?', bn: 'এক কেজি আলুর দাম কত?' },
  { id: 'a2-6', level: 'A2', text: 'We should plant more trees to save our environment.', bn: 'পরিবেশ বাঁচাতে আমাদের আরও গাছ লাগানো উচিত।' },
  { id: 'a2-7', level: 'A2', text: 'My favourite subject is science because I love experiments.', bn: 'আমার প্রিয় বিষয় বিজ্ঞান, কারণ আমি পরীক্ষা-নিরীক্ষা ভালোবাসি।' },
  { id: 'a2-8', level: 'A2', text: 'Victory Day is celebrated on the sixteenth of December.', bn: 'বিজয় দিবস ১৬ ডিসেম্বর উদযাপিত হয়।' },
  { id: 'b1-1', level: 'B1', text: 'If I study regularly, I will get a good result in the SSC exam.', bn: 'নিয়মিত পড়লে SSC পরীক্ষায় ভালো ফল করব।' },
  { id: 'b1-2', level: 'B1', text: 'Floods damage crops and make people homeless every year.', bn: 'বন্যা প্রতি বছর ফসলের ক্ষতি করে ও মানুষকে গৃহহীন করে।' },
  { id: 'b1-3', level: 'B1', text: 'The Language Movement of 1952 is a proud part of our history.', bn: '১৯৫২ সালের ভাষা আন্দোলন আমাদের ইতিহাসের গৌরবময় অংশ।' },
  { id: 'b1-4', level: 'B1', text: 'Although the road was muddy, the students reached school on time.', bn: 'রাস্তা কাদাময় হলেও শিক্ষার্থীরা সময়মতো স্কুলে পৌঁছেছিল।' },
  { id: 'b1-5', level: 'B1', text: 'Mobile phones can help us learn, but we must use them wisely.', bn: 'মোবাইল ফোন শেখায় সাহায্য করে, তবে বুঝে-শুনে ব্যবহার করতে হবে।' },
  { id: 'b1-6', level: 'B1', text: 'My aim in life is to become a doctor and serve poor people.', bn: 'আমার জীবনের লক্ষ্য ডাক্তার হয়ে গরিব মানুষের সেবা করা।' },
  { id: 'b1-7', level: 'B1', text: 'The Padma Bridge has made travel to the south much easier.', bn: 'পদ্মা সেতু দক্ষিণাঞ্চলে যাতায়াত অনেক সহজ করেছে।' },
  { id: 'b1-8', level: 'B1', text: 'Reading newspapers every day improves our knowledge and vocabulary.', bn: 'প্রতিদিন পত্রিকা পড়লে জ্ঞান ও শব্দভান্ডার বাড়ে।' },
]

export const ASK_SUGGESTIONS: string[] = [
  'Present perfect আর past indefinite-এর পার্থক্য কী?',
  '"I am agree with you" — বাক্যটি ভুল কেন?',
  'Tag question-এ "I am" থাকলে কী হয়?',
  'SSC-তে paragraph লেখার কাঠামো কেমন হওয়া উচিত?',
  '"আমি গতকাল বাজারে গিয়েছিলাম" ইংরেজিতে কী হবে?',
  'Since আর for কখন ব্যবহার করব?',
]
