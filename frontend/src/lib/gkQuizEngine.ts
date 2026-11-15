// ============================================
// JPID PUBLIC SCHOOL — GK Quiz Engine & Question Bank
// ============================================
// Structured, factually verified bilingual General Knowledge questions
// for school students (Classes 1–12).
// Covers 8 categories:
// 1. India GK
// 2. World GK
// 3. Science
// 4. Geography
// 5. History
// 6. Sports
// 7. Important Days
// 8. Animals & Nature
// ============================================

export type GkCategory =
  | 'india'
  | 'world'
  | 'science'
  | 'geography'
  | 'history'
  | 'sports'
  | 'important_days'
  | 'nature';

export interface GkOption {
  id: 'A' | 'B' | 'C' | 'D';
  text: {
    en: string;
    hi: string;
  };
}

export interface GkQuestion {
  id: number;
  category: GkCategory;
  categoryLabel: {
    en: string;
    hi: string;
  };
  question: {
    en: string;
    hi: string;
  };
  options: [GkOption, GkOption, GkOption, GkOption];
  correctOptionId: 'A' | 'B' | 'C' | 'D';
  explanation?: {
    en: string;
    hi: string;
  };
}

export const SECONDS_PER_QUESTION = 10;
export const POINTS_PER_CORRECT = 10;
export const QUESTIONS_PER_ROUND = 10;

export const GK_QUESTIONS_BANK: GkQuestion[] = [
  // ----------------------------------------------------
  // Category 1: India GK
  // ----------------------------------------------------
  {
    id: 1,
    category: 'india',
    categoryLabel: { en: 'India GK', hi: 'भारत सामान्य ज्ञान' },
    question: {
      en: 'What is the capital city of India?',
      hi: 'भारत की राजधानी कौन सा शहर है?',
    },
    options: [
      { id: 'A', text: { en: 'Mumbai', hi: 'मुंबई' } },
      { id: 'B', text: { en: 'New Delhi', hi: 'नई दिल्ली' } },
      { id: 'C', text: { en: 'Kolkata', hi: 'कोलकाता' } },
      { id: 'D', text: { en: 'Chennai', hi: 'चेन्नई' } },
    ],
    correctOptionId: 'B',
  },
  {
    id: 2,
    category: 'india',
    categoryLabel: { en: 'India GK', hi: 'भारत सामान्य ज्ञान' },
    question: {
      en: 'What is the national animal of India?',
      hi: 'भारत का राष्ट्रीय पशु कौन सा है?',
    },
    options: [
      { id: 'A', text: { en: 'Lion', hi: 'शेर' } },
      { id: 'B', text: { en: 'Elephant', hi: 'हाथी' } },
      { id: 'C', text: { en: 'Royal Bengal Tiger', hi: 'रॉयल बंगाल टाइगर (बाघ)' } },
      { id: 'D', text: { en: 'Leopard', hi: 'तेंदुआ' } },
    ],
    correctOptionId: 'C',
  },
  {
    id: 3,
    category: 'india',
    categoryLabel: { en: 'India GK', hi: 'भारत सामान्य ज्ञान' },
    question: {
      en: 'Who is known as the Father of the Indian Constitution?',
      hi: 'भारतीय संविधान के जनक के रूप में किसे जाना जाता है?',
    },
    options: [
      { id: 'A', text: { en: 'Mahatma Gandhi', hi: 'महात्मा गांधी' } },
      { id: 'B', text: { en: 'Dr. B. R. Ambedkar', hi: 'डॉ. बी. आर. अम्बेडकर' } },
      { id: 'C', text: { en: 'Jawaharlal Nehru', hi: 'जवाहरलाल नेहरू' } },
      { id: 'D', text: { en: 'Sardar Vallabhbhai Patel', hi: 'सरदार वल्लभभाई पटेल' } },
    ],
    correctOptionId: 'B',
  },
  {
    id: 4,
    category: 'india',
    categoryLabel: { en: 'India GK', hi: 'भारत सामान्य ज्ञान' },
    question: {
      en: 'Which Indian city is known as the "Silicon Valley of India"?',
      hi: 'भारत के किस शहर को "भारत की सिलिकॉन वैली" कहा जाता है?',
    },
    options: [
      { id: 'A', text: { en: 'Hyderabad', hi: 'हैदराबाद' } },
      { id: 'B', text: { en: 'Pune', hi: 'पुणे' } },
      { id: 'C', text: { en: 'Bengaluru', hi: 'बेंगलुरु' } },
      { id: 'D', text: { en: 'Gurugram', hi: 'गुरुग्राम' } },
    ],
    correctOptionId: 'C',
  },
  {
    id: 5,
    category: 'india',
    categoryLabel: { en: 'India GK', hi: 'भारत सामान्य ज्ञान' },
    question: {
      en: 'What is the national aquatic animal of India?',
      hi: 'भारत का राष्ट्रीय जलीय जीव कौन सा है?',
    },
    options: [
      { id: 'A', text: { en: 'Blue Whale', hi: 'ब्लू व्हेल' } },
      { id: 'B', text: { en: 'Ganges River Dolphin', hi: 'गंगा नदी डॉल्फ़िन' } },
      { id: 'C', text: { en: 'Gharial', hi: 'घड़ियाल' } },
      { id: 'D', text: { en: 'Sea Turtle', hi: 'समुद्री कछुआ' } },
    ],
    correctOptionId: 'B',
  },
  {
    id: 6,
    category: 'india',
    categoryLabel: { en: 'India GK', hi: 'भारत सामान्य ज्ञान' },
    question: {
      en: 'Who was the first President of Independent India?',
      hi: 'स्वतंत्र भारत के प्रथम राष्ट्रपति कौन थे?',
    },
    options: [
      { id: 'A', text: { en: 'Dr. Rajendra Prasad', hi: 'डॉ. राजेंद्र प्रसाद' } },
      { id: 'B', text: { en: 'Dr. S. Radhakrishnan', hi: 'डॉ. एस. राधाकृष्णन' } },
      { id: 'C', text: { en: 'Dr. Zakir Husain', hi: 'डॉ. ज़ाकिर हुसैन' } },
      { id: 'D', text: { en: 'Lal Bahadur Shastri', hi: 'लाल बहादुर शास्त्री' } },
    ],
    correctOptionId: 'A',
  },

  // ----------------------------------------------------
  // Category 2: World GK
  // ----------------------------------------------------
  {
    id: 7,
    category: 'world',
    categoryLabel: { en: 'World GK', hi: 'विश्व सामान्य ज्ञान' },
    question: {
      en: 'Which is the largest ocean on Earth?',
      hi: 'पृथ्वी पर सबसे बड़ा महासागर कौन सा है?',
    },
    options: [
      { id: 'A', text: { en: 'Atlantic Ocean', hi: 'अटलांटिक महासागर' } },
      { id: 'B', text: { en: 'Indian Ocean', hi: 'हिंद महासागर' } },
      { id: 'C', text: { en: 'Pacific Ocean', hi: 'प्रशांत महासागर' } },
      { id: 'D', text: { en: 'Arctic Ocean', hi: 'आर्कटिक महासागर' } },
    ],
    correctOptionId: 'C',
  },
  {
    id: 8,
    category: 'world',
    categoryLabel: { en: 'World GK', hi: 'विश्व सामान्य ज्ञान' },
    question: {
      en: 'Which continent has the largest land area?',
      hi: 'क्षेत्रफल की दृष्टि से सबसे बड़ा महाद्वीप कौन सा है?',
    },
    options: [
      { id: 'A', text: { en: 'Africa', hi: 'अफ्रीका' } },
      { id: 'B', text: { en: 'Asia', hi: 'एशिया' } },
      { id: 'C', text: { en: 'North America', hi: 'उत्तरी अमेरिका' } },
      { id: 'D', text: { en: 'Europe', hi: 'यूरोप' } },
    ],
    correctOptionId: 'B',
  },
  {
    id: 9,
    category: 'world',
    categoryLabel: { en: 'World GK', hi: 'विश्व सामान्य ज्ञान' },
    question: {
      en: 'What is the currency of Japan?',
      hi: 'जापान की मुद्रा क्या है?',
    },
    options: [
      { id: 'A', text: { en: 'Yuan', hi: 'युआन' } },
      { id: 'B', text: { en: 'Won', hi: 'वोन' } },
      { id: 'C', text: { en: 'Yen', hi: 'येन' } },
      { id: 'D', text: { en: 'Dollar', hi: 'डॉलर' } },
    ],
    correctOptionId: 'C',
  },
  {
    id: 10,
    category: 'world',
    categoryLabel: { en: 'World GK', hi: 'विश्व सामान्य ज्ञान' },
    question: {
      en: 'Which country is widely known as the "Land of the Rising Sun"?',
      hi: 'किस देश को "उगते सूरज की भूमि" कहा जाता है?',
    },
    options: [
      { id: 'A', text: { en: 'Norway', hi: 'नॉर्वे' } },
      { id: 'B', text: { en: 'Japan', hi: 'जापान' } },
      { id: 'C', text: { en: 'New Zealand', hi: 'न्यूजीलैंड' } },
      { id: 'D', text: { en: 'Thailand', hi: 'थाईलैंड' } },
    ],
    correctOptionId: 'B',
  },
  {
    id: 11,
    category: 'world',
    categoryLabel: { en: 'World GK', hi: 'विश्व सामान्य ज्ञान' },
    question: {
      en: 'Which country has the world\'s largest population?',
      hi: 'विश्व में सबसे अधिक जनसंख्या वाला देश कौन सा है?',
    },
    options: [
      { id: 'A', text: { en: 'India', hi: 'भारत' } },
      { id: 'B', text: { en: 'China', hi: 'चीन' } },
      { id: 'C', text: { en: 'USA', hi: 'संयुक्त राज्य अमेरिका' } },
      { id: 'D', text: { en: 'Indonesia', hi: 'इंडोनेशिया' } },
    ],
    correctOptionId: 'A',
  },

  // ----------------------------------------------------
  // Category 3: Science
  // ----------------------------------------------------
  {
    id: 12,
    category: 'science',
    categoryLabel: { en: 'Science', hi: 'विज्ञान' },
    question: {
      en: 'Which planet is known as the "Red Planet"?',
      hi: 'किस ग्रह को "लाल ग्रह" के नाम से जाना जाता है?',
    },
    options: [
      { id: 'A', text: { en: 'Venus', hi: 'शुक्र' } },
      { id: 'B', text: { en: 'Mars', hi: 'मंगल' } },
      { id: 'C', text: { en: 'Jupiter', hi: 'बृहस्पति' } },
      { id: 'D', text: { en: 'Saturn', hi: 'शनि' } },
    ],
    correctOptionId: 'B',
  },
  {
    id: 13,
    category: 'science',
    categoryLabel: { en: 'Science', hi: 'विज्ञान' },
    question: {
      en: 'Which gas do plants absorb from the air during photosynthesis?',
      hi: 'प्रकाश संश्लेषण के दौरान पौधे हवा से कौन सी गैस अवशोषित करते हैं?',
    },
    options: [
      { id: 'A', text: { en: 'Oxygen', hi: 'ऑक्सीजन' } },
      { id: 'B', text: { en: 'Nitrogen', hi: 'नाइट्रोजन' } },
      { id: 'C', text: { en: 'Carbon Dioxide', hi: 'कार्बन डाइऑक्साइड' } },
      { id: 'D', text: { en: 'Hydrogen', hi: 'हाइड्रोजन' } },
    ],
    correctOptionId: 'C',
  },
  {
    id: 14,
    category: 'science',
    categoryLabel: { en: 'Science', hi: 'विज्ञान' },
    question: {
      en: 'What is the hardest naturally occurring substance on Earth?',
      hi: 'पृथ्वी पर पाया जाने वाला सबसे कठोर प्राकृतिक पदार्थ कौन सा है?',
    },
    options: [
      { id: 'A', text: { en: 'Gold', hi: 'सोना' } },
      { id: 'B', text: { en: 'Iron', hi: 'लोहा' } },
      { id: 'C', text: { en: 'Diamond', hi: 'हीरा' } },
      { id: 'D', text: { en: 'Platinum', hi: 'प्लेटिनम' } },
    ],
    correctOptionId: 'C',
  },
  {
    id: 15,
    category: 'science',
    categoryLabel: { en: 'Science', hi: 'विज्ञान' },
    question: {
      en: 'Which is the largest organ of the human body?',
      hi: 'मानव शरीर का सबसे बड़ा अंग कौन सा है?',
    },
    options: [
      { id: 'A', text: { en: 'Heart', hi: 'हृदय' } },
      { id: 'B', text: { en: 'Liver', hi: 'यकृत (लिवर)' } },
      { id: 'C', text: { en: 'Skin', hi: 'त्वचा' } },
      { id: 'D', text: { en: 'Brain', hi: 'मस्तिष्क' } },
    ],
    correctOptionId: 'C',
  },
  {
    id: 16,
    category: 'science',
    categoryLabel: { en: 'Science', hi: 'विज्ञान' },
    question: {
      en: 'At what temperature does pure water freeze in Celsius?',
      hi: 'शुद्ध जल कितने डिग्री सेल्सियस पर जमता है?',
    },
    options: [
      { id: 'A', text: { en: '0°C', hi: '0°C' } },
      { id: 'B', text: { en: '10°C', hi: '10°C' } },
      { id: 'C', text: { en: '-10°C', hi: '-10°C' } },
      { id: 'D', text: { en: '100°C', hi: '100°C' } },
    ],
    correctOptionId: 'A',
  },
  {
    id: 17,
    category: 'science',
    categoryLabel: { en: 'Science', hi: 'विज्ञान' },
    question: {
      en: 'Which is the closest star to planet Earth?',
      hi: 'पृथ्वी ग्रह का सबसे निकटतम तारा कौन सा है?',
    },
    options: [
      { id: 'A', text: { en: 'Proxima Centauri', hi: 'प्रॉक्सिमा सेंटॉरी' } },
      { id: 'B', text: { en: 'The Sun', hi: 'सूर्य' } },
      { id: 'C', text: { en: 'Sirius', hi: 'सीरियस' } },
      { id: 'D', text: { en: 'Polaris', hi: 'ध्रुव तारा' } },
    ],
    correctOptionId: 'B',
  },

  // ----------------------------------------------------
  // Category 4: Geography
  // ----------------------------------------------------
  {
    id: 18,
    category: 'geography',
    categoryLabel: { en: 'Geography', hi: 'भूगोल' },
    question: {
      en: 'Which is the highest mountain peak in the world?',
      hi: 'विश्व की सबसे ऊँची पर्वत चोटी कौन सी है?',
    },
    options: [
      { id: 'A', text: { en: 'K2 (Godwin Austen)', hi: 'K2 (गॉडविन ऑस्टिन)' } },
      { id: 'B', text: { en: 'Mount Everest', hi: 'माउंट एवरेस्ट' } },
      { id: 'C', text: { en: 'Kangchenjunga', hi: 'कंचनजंघा' } },
      { id: 'D', text: { en: 'Makalu', hi: 'मकालू' } },
    ],
    correctOptionId: 'B',
  },
  {
    id: 19,
    category: 'geography',
    categoryLabel: { en: 'Geography', hi: 'भूगोल' },
    question: {
      en: 'Which is the longest river in the world?',
      hi: 'विश्व की सबसे लंबी नदी कौन सी है?',
    },
    options: [
      { id: 'A', text: { en: 'Amazon River', hi: 'अमेज़न नदी' } },
      { id: 'B', text: { en: 'Nile River', hi: 'नील नदी' } },
      { id: 'C', text: { en: 'Ganga River', hi: 'गंगा नदी' } },
      { id: 'D', text: { en: 'Yangtze River', hi: 'यांग्त्ज़ी नदी' } },
    ],
    correctOptionId: 'B',
  },
  {
    id: 20,
    category: 'geography',
    categoryLabel: { en: 'Geography', hi: 'भूगोल' },
    question: {
      en: 'Which is the capital city of Uttar Pradesh?',
      hi: 'उत्तर प्रदेश की राजधानी कौन सा शहर है?',
    },
    options: [
      { id: 'A', text: { en: 'Kanpur', hi: 'कानपुर' } },
      { id: 'B', text: { en: 'Varanasi', hi: 'वाराणसी' } },
      { id: 'C', text: { en: 'Lucknow', hi: 'लखनऊ' } },
      { id: 'D', text: { en: 'Prayagraj', hi: 'प्रयागराज' } },
    ],
    correctOptionId: 'C',
  },
  {
    id: 21,
    category: 'geography',
    categoryLabel: { en: 'Geography', hi: 'भूगोल' },
    question: {
      en: 'Which is the largest hot desert in the world?',
      hi: 'विश्व का सबसे बड़ा गर्म रेगिस्तान कौन सा है?',
    },
    options: [
      { id: 'A', text: { en: 'Thar Desert', hi: 'थार रेगिस्तान' } },
      { id: 'B', text: { en: 'Sahara Desert', hi: 'सहारा रेगिस्तान' } },
      { id: 'C', text: { en: 'Gobi Desert', hi: 'गोबी रेगिस्तान' } },
      { id: 'D', text: { en: 'Kalahari Desert', hi: 'कालाहारी रेगिस्तान' } },
    ],
    correctOptionId: 'B',
  },
  {
    id: 22,
    category: 'geography',
    categoryLabel: { en: 'Geography', hi: 'भूगोल' },
    question: {
      en: 'Which Indian state has the longest coastline?',
      hi: 'भारत के किस राज्य की तटरेखा सबसे लंबी है?',
    },
    options: [
      { id: 'A', text: { en: 'Maharashtra', hi: 'महाराष्ट्र' } },
      { id: 'B', text: { en: 'Tamil Nadu', hi: 'तमिलनाडु' } },
      { id: 'C', text: { en: 'Gujarat', hi: 'गुजरात' } },
      { id: 'D', text: { en: 'Andhra Pradesh', hi: 'आंध्र प्रदेश' } },
    ],
    correctOptionId: 'C',
  },

  // ----------------------------------------------------
  // Category 5: History
  // ----------------------------------------------------
  {
    id: 23,
    category: 'history',
    categoryLabel: { en: 'History', hi: 'इतिहास' },
    question: {
      en: 'In which year did India gain Independence from British rule?',
      hi: 'भारत को ब्रिटिश शासन से किस वर्ष स्वतंत्रता मिली?',
    },
    options: [
      { id: 'A', text: { en: '1945', hi: '1945' } },
      { id: 'B', text: { en: '1947', hi: '1947' } },
      { id: 'C', text: { en: '1950', hi: '1950' } },
      { id: 'D', text: { en: '1942', hi: '1942' } },
    ],
    correctOptionId: 'B',
  },
  {
    id: 24,
    category: 'history',
    categoryLabel: { en: 'History', hi: 'इतिहास' },
    question: {
      en: 'Which Mughal Emperor built the Taj Mahal in Agra?',
      hi: 'आगरा में ताजमहल का निर्माण किस मुग़ल सम्राट ने करवाया था?',
    },
    options: [
      { id: 'A', text: { en: 'Akbar', hi: 'अकबर' } },
      { id: 'B', text: { en: 'Jahangir', hi: 'जहाँगीर' } },
      { id: 'C', text: { en: 'Shah Jahan', hi: 'शाहजहाँ' } },
      { id: 'D', text: { en: 'Babur', hi: 'बाबर' } },
    ],
    correctOptionId: 'C',
  },
  {
    id: 25,
    category: 'history',
    categoryLabel: { en: 'History', hi: 'इतिहास' },
    question: {
      en: 'Who was the first woman Prime Minister of India?',
      hi: 'भारत की प्रथम महिला प्रधानमंत्री कौन थीं?',
    },
    options: [
      { id: 'A', text: { en: 'Sarojini Naidu', hi: 'सरोजिनी नायडू' } },
      { id: 'B', text: { en: 'Indira Gandhi', hi: 'इंदिरा गांधी' } },
      { id: 'C', text: { en: 'Pratibha Patil', hi: 'प्रतिभा पाटिल' } },
      { id: 'D', text: { en: 'Sushma Swaraj', hi: 'सुषमा स्वराज' } },
    ],
    correctOptionId: 'B',
  },
  {
    id: 26,
    category: 'history',
    categoryLabel: { en: 'History', hi: 'इतिहास' },
    question: {
      en: 'Where was the ancient and renowned Nalanda University located?',
      hi: 'प्राचीन और प्रसिद्ध नालंदा विश्वविद्यालय कहाँ स्थित था?',
    },
    options: [
      { id: 'A', text: { en: 'Bihar', hi: 'बिहार' } },
      { id: 'B', text: { en: 'Uttar Pradesh', hi: 'उत्तर प्रदेश' } },
      { id: 'C', text: { en: 'Madhya Pradesh', hi: 'मध्य प्रदेश' } },
      { id: 'D', text: { en: 'Odisha', hi: 'ओडिशा' } },
    ],
    correctOptionId: 'A',
  },
  {
    id: 27,
    category: 'history',
    categoryLabel: { en: 'History', hi: 'इतिहास' },
    question: {
      en: 'Who was the founder of the Maurya Empire in ancient India?',
      hi: 'प्राचीन भारत में मौर्य साम्राज्य के संस्थापक कौन थे?',
    },
    options: [
      { id: 'A', text: { en: 'Ashoka the Great', hi: 'सम्राट अशोक' } },
      { id: 'B', text: { en: 'Chandragupta Maurya', hi: 'चन्द्रगुप्त मौर्य' } },
      { id: 'C', text: { en: 'Bindusara', hi: 'बिन्दुसार' } },
      { id: 'D', text: { en: 'Harshavardhana', hi: 'हर्षवर्धन' } },
    ],
    correctOptionId: 'B',
  },

  // ----------------------------------------------------
  // Category 6: Sports
  // ----------------------------------------------------
  {
    id: 28,
    category: 'sports',
    categoryLabel: { en: 'Sports', hi: 'खेलकूद' },
    question: {
      en: 'Major Dhyan Chand is legendary for which sport?',
      hi: 'मेजर ध्यानचंद किस खेल के महान खिलाड़ी थे?',
    },
    options: [
      { id: 'A', text: { en: 'Cricket', hi: 'क्रिकेट' } },
      { id: 'B', text: { en: 'Field Hockey', hi: 'हॉकी' } },
      { id: 'C', text: { en: 'Football', hi: 'फ़ुटबॉल' } },
      { id: 'D', text: { en: 'Badminton', hi: 'बैडमिंटन' } },
    ],
    correctOptionId: 'B',
  },
  {
    id: 29,
    category: 'sports',
    categoryLabel: { en: 'Sports', hi: 'खेलकूद' },
    question: {
      en: 'How many players are on the field in one cricket team?',
      hi: 'क्रिकेट की एक टीम में मैदान पर कितने खिलाड़ी होते हैं?',
    },
    options: [
      { id: 'A', text: { en: '9', hi: '9' } },
      { id: 'B', text: { en: '10', hi: '10' } },
      { id: 'C', text: { en: '11', hi: '11' } },
      { id: 'D', text: { en: '12', hi: '12' } },
    ],
    correctOptionId: 'C',
  },
  {
    id: 30,
    category: 'sports',
    categoryLabel: { en: 'Sports', hi: 'खेलकूद' },
    question: {
      en: 'Every how many years are the Olympic Games traditionally held?',
      hi: 'ओलंपिक खेल सामान्यतः कितने वर्षों के अंतराल पर आयोजित होते हैं?',
    },
    options: [
      { id: 'A', text: { en: '2 years', hi: '2 वर्ष' } },
      { id: 'B', text: { en: '3 years', hi: '3 वर्ष' } },
      { id: 'C', text: { en: '4 years', hi: '4 वर्ष' } },
      { id: 'D', text: { en: '5 years', hi: '5 वर्ष' } },
    ],
    correctOptionId: 'C',
  },
  {
    id: 31,
    category: 'sports',
    categoryLabel: { en: 'Sports', hi: 'खेलकूद' },
    question: {
      en: 'Which Indian cricketer is famously known as the "Master Blaster"?',
      hi: 'किस भारतीय क्रिकेटर को "मास्टर ब्लास्टर" के नाम से जाना जाता है?',
    },
    options: [
      { id: 'A', text: { en: 'Kapil Dev', hi: 'कपिल देव' } },
      { id: 'B', text: { en: 'Sachin Tendulkar', hi: 'सचिन तेंदुलकर' } },
      { id: 'C', text: { en: 'Virat Kohli', hi: 'विराट कोहली' } },
      { id: 'D', text: { en: 'MS Dhoni', hi: 'एम. एस. धोनी' } },
    ],
    correctOptionId: 'B',
  },
  {
    id: 32,
    category: 'sports',
    categoryLabel: { en: 'Sports', hi: 'खेलकूद' },
    question: {
      en: 'Neeraj Chopra won an Olympic Gold Medal for India in which athletic event?',
      hi: 'नीरज चोपड़ा ने भारत के लिए किस एथलेटिक्स स्पर्धा में ओलंपिक स्वर्ण पदक जीता?',
    },
    options: [
      { id: 'A', text: { en: 'Long Jump', hi: 'लंबी कूद' } },
      { id: 'B', text: { en: 'Javelin Throw', hi: 'भाला फेंक (जैवलीन थ्रो)' } },
      { id: 'C', text: { en: 'Shot Put', hi: 'गोला फेंक (शॉट पुट)' } },
      { id: 'D', text: { en: 'High Jump', hi: 'ऊँची कूद' } },
    ],
    correctOptionId: 'B',
  },

  // ----------------------------------------------------
  // Category 7: Important Days
  // ----------------------------------------------------
  {
    id: 33,
    category: 'important_days',
    categoryLabel: { en: 'Important Days', hi: 'महत्वपूर्ण दिवस' },
    question: {
      en: 'On which date does India celebrate Republic Day every year?',
      hi: 'भारत में प्रतिवर्ष गणतंत्र दिवस किस तारीख को मनाया जाता है?',
    },
    options: [
      { id: 'A', text: { en: '15 August', hi: '15 अगस्त' } },
      { id: 'B', text: { en: '26 January', hi: '26 जनवरी' } },
      { id: 'C', text: { en: '2 October', hi: '2 अक्टूबर' } },
      { id: 'D', text: { en: '26 November', hi: '26 नवंबर' } },
    ],
    correctOptionId: 'B',
  },
  {
    id: 34,
    category: 'important_days',
    categoryLabel: { en: 'Important Days', hi: 'महत्वपूर्ण दिवस' },
    question: {
      en: 'Teachers\' Day in India is celebrated on which date?',
      hi: 'भारत में शिक्षक दिवस किस तारीख को मनाया जाता है?',
    },
    options: [
      { id: 'A', text: { en: '5 September', hi: '5 सितंबर' } },
      { id: 'B', text: { en: '14 November', hi: '14 नवंबर' } },
      { id: 'C', text: { en: '28 February', hi: '28 फ़रवरी' } },
      { id: 'D', text: { en: '5 October', hi: '5 अक्टूबर' } },
    ],
    correctOptionId: 'A',
  },
  {
    id: 35,
    category: 'important_days',
    categoryLabel: { en: 'Important Days', hi: 'महत्वपूर्ण दिवस' },
    question: {
      en: 'When is World Environment Day celebrated globally?',
      hi: 'विश्व पर्यावरण दिवस पूरे विश्व में कब मनाया जाता है?',
    },
    options: [
      { id: 'A', text: { en: '22 April', hi: '22 अप्रैल' } },
      { id: 'B', text: { en: '5 June', hi: '5 जून' } },
      { id: 'C', text: { en: '16 September', hi: '16 सितंबर' } },
      { id: 'D', text: { en: '1 December', hi: '1 दिसंबर' } },
    ],
    correctOptionId: 'B',
  },
  {
    id: 36,
    category: 'important_days',
    categoryLabel: { en: 'Important Days', hi: 'महत्वपूर्ण दिवस' },
    question: {
      en: 'Children\'s Day in India is celebrated on November 14 in honor of whose birthday?',
      hi: 'भारत में 14 नवंबर को बाल दिवस किसके जन्मदिन के उपलक्ष्य में मनाया जाता है?',
    },
    options: [
      { id: 'A', text: { en: 'Mahatma Gandhi', hi: 'महात्मा गांधी' } },
      { id: 'B', text: { en: 'Pt. Jawaharlal Nehru', hi: 'पं. जवाहरलाल नेहरू' } },
      { id: 'C', text: { en: 'Dr. A. P. J. Abdul Kalam', hi: 'डॉ. ए. पी. जे. अब्दुल कलाम' } },
      { id: 'D', text: { en: 'Subhas Chandra Bose', hi: 'सुभाष चंद्र बोस' } },
    ],
    correctOptionId: 'B',
  },
  {
    id: 37,
    category: 'important_days',
    categoryLabel: { en: 'Important Days', hi: 'महत्वपूर्ण दिवस' },
    question: {
      en: 'On which date is International Yoga Day observed every year?',
      hi: 'अंतर्राष्ट्रीय योग दिवस प्रतिवर्ष किस तारीख को मनाया जाता है?',
    },
    options: [
      { id: 'A', text: { en: '21 June', hi: '21 जून' } },
      { id: 'B', text: { en: '1 May', hi: '1 मई' } },
      { id: 'C', text: { en: '15 July', hi: '15 जुलाई' } },
      { id: 'D', text: { en: '8 March', hi: '8 मार्च' } },
    ],
    correctOptionId: 'A',
  },

  // ----------------------------------------------------
  // Category 8: Animals & Nature
  // ----------------------------------------------------
  {
    id: 38,
    category: 'nature',
    categoryLabel: { en: 'Animals & Nature', hi: 'पशु एवं प्रकृति' },
    question: {
      en: 'Which is the fastest land animal in the world?',
      hi: 'विश्व का सबसे तेज दौड़ने वाला थल पशु कौन सा है?',
    },
    options: [
      { id: 'A', text: { en: 'Cheetah', hi: 'चीता' } },
      { id: 'B', text: { en: 'Leopard', hi: 'तेंदुआ' } },
      { id: 'C', text: { en: 'Horse', hi: 'घोड़ा' } },
      { id: 'D', text: { en: 'Greyhound', hi: 'ग्रेहाउंड' } },
    ],
    correctOptionId: 'A',
  },
  {
    id: 39,
    category: 'nature',
    categoryLabel: { en: 'Animals & Nature', hi: 'पशु एवं प्रकृति' },
    question: {
      en: 'Which is the largest living mammal on Earth?',
      hi: 'पृथ्वी पर सबसे बड़ा जीवित स्तनपायी जीव कौन सा है?',
    },
    options: [
      { id: 'A', text: { en: 'African Elephant', hi: 'अफ़्रीकी हाथी' } },
      { id: 'B', text: { en: 'Blue Whale', hi: 'ब्लू व्हेल' } },
      { id: 'C', text: { en: 'Giraffe', hi: 'जिराफ़' } },
      { id: 'D', text: { en: 'Hippopotamus', hi: 'दरियाई घोड़ा' } },
    ],
    correctOptionId: 'B',
  },
  {
    id: 40,
    category: 'nature',
    categoryLabel: { en: 'Animals & Nature', hi: 'पशु एवं प्रकृति' },
    question: {
      en: 'Which is the only bird that can fly backwards?',
      hi: 'कौन सा एकमात्र पक्षी पीछे की ओर भी उड़ सकता है?',
    },
    options: [
      { id: 'A', text: { en: 'Sparrow', hi: 'गौरैया' } },
      { id: 'B', text: { en: 'Hummingbird', hi: 'हमिंगबर्ड' } },
      { id: 'C', text: { en: 'Woodpecker', hi: 'कठफोड़वा' } },
      { id: 'D', text: { en: 'Kingfisher', hi: 'किंगफिशर' } },
    ],
    correctOptionId: 'B',
  },
  {
    id: 41,
    category: 'nature',
    categoryLabel: { en: 'Animals & Nature', hi: 'पशु एवं प्रकृति' },
    question: {
      en: 'Which is the tallest living animal on land?',
      hi: 'धरती पर रहने वाला सबसे ऊँचा जीवित जानवर कौन सा है?',
    },
    options: [
      { id: 'A', text: { en: 'Elephant', hi: 'हाथी' } },
      { id: 'B', text: { en: 'Giraffe', hi: 'जिराफ़' } },
      { id: 'C', text: { en: 'Camel', hi: 'ऊँट' } },
      { id: 'D', text: { en: 'Ostrich', hi: 'शुतुरमुर्ग' } },
    ],
    correctOptionId: 'B',
  },
  {
    id: 42,
    category: 'nature',
    categoryLabel: { en: 'Animals & Nature', hi: 'पशु एवं प्रकृति' },
    question: {
      en: 'What is the national tree of India?',
      hi: 'भारत का राष्ट्रीय वृक्ष कौन सा है?',
    },
    options: [
      { id: 'A', text: { en: 'Neem Tree', hi: 'नीम का पेड़' } },
      { id: 'B', text: { en: 'Banyan Tree', hi: 'बरगद का पेड़' } },
      { id: 'C', text: { en: 'Peepal Tree', hi: 'पीपल का पेड़' } },
      { id: 'D', text: { en: 'Mango Tree', hi: 'आम का पेड़' } },
    ],
    correctOptionId: 'B',
  },
];

/**
 * Shuffles an array randomly using Fisher-Yates algorithm.
 */
function shuffleArray<T>(array: T[]): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Selects a balanced set of random questions from the bank for a single quiz round.
 * Guarantees questions from all 8 categories are represented.
 */
export function getRandomGkQuizQuestions(count: number = QUESTIONS_PER_ROUND): GkQuestion[] {
  const categories: GkCategory[] = [
    'india',
    'world',
    'science',
    'geography',
    'history',
    'sports',
    'important_days',
    'nature',
  ];

  const picked: GkQuestion[] = [];
  const pickedIds = new Set<number>();

  // Step 1: Pick at least 1 question from each of the 8 categories to guarantee balanced diversity
  const shuffledCategories = shuffleArray(categories);
  for (const cat of shuffledCategories) {
    const pool = GK_QUESTIONS_BANK.filter((q) => q.category === cat && !pickedIds.has(q.id));
    if (pool.length > 0) {
      const q = pool[Math.floor(Math.random() * pool.length)];
      picked.push(q);
      pickedIds.add(q.id);
    }
  }

  // Step 2: Fill remaining slots up to requested count from remaining questions
  const remainingPool = shuffleArray(GK_QUESTIONS_BANK.filter((q) => !pickedIds.has(q.id)));
  while (picked.length < count && remainingPool.length > 0) {
    const q = remainingPool.pop()!;
    picked.push(q);
    pickedIds.add(q.id);
  }

  // Step 3: Shuffle the final question order
  return shuffleArray(picked).slice(0, count);
}

