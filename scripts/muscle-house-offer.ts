/**
 * Muscle House — New Year Fitness Offer and the Standard Personal Training package,
 * exactly as approved by the gym owner. Used by `npm run plans:load-offer` and the demo seed.
 */
const GYM_FEATURES = ['Strength & cardio training equipment', 'General floor assistance from trainers', 'Locker and shower facilities'];

export const OFFER_SETTINGS = {
  promo: {
    title: 'New Year Fitness Offer',
    tagline: 'Full gym access · Strength & cardio equipment · Floor assistance from trainers · Lockers & showers',
  },
  welcomeHeadline: 'Your fitness. Your new year.',
  welcomeMessage: 'Join in a few minutes, tell us what you are looking for, or pick up where you left off.',
};

export const OFFER_PLANS = [
  { name: '1 Month', duration: 1, durationUnit: 'MONTHS', originalPrice: '3000', finalPrice: '2500', benefits: ['1 month of full gym access', ...GYM_FEATURES] },
  { name: '3 Months', duration: 3, durationUnit: 'MONTHS', originalPrice: '6000', finalPrice: '5500', benefits: ['3 months of full gym access', ...GYM_FEATURES] },
  { name: '6 Months', duration: 6, durationUnit: 'MONTHS', originalPrice: '9000', finalPrice: '8000', benefits: ['6 months of full gym access', ...GYM_FEATURES] },
  {
    name: '12 Months', duration: 12, durationUnit: 'MONTHS', originalPrice: '15000', finalPrice: '12000', isFeatured: true, badge: '+ Free gym bag',
    benefits: ['12 months of full gym access', ...GYM_FEATURES, 'One complimentary Muscle House gym bag — FREE'],
  },
  {
    name: 'Standard PT', category: 'PERSONAL_TRAINING', duration: 22, durationUnit: 'DAYS', sessions: 12, originalPrice: '12000', finalPrice: '12000',
    description: '3–4 sessions / week',
    benefits: [
      '12 one-to-one PT sessions', '45–60 minutes per session', 'Initial fitness assessment', 'Personalized workout plan', 'Basic nutrition guidance',
      'Weekly progress monitoring', 'Trainer supervision', 'Gym access during package validity', 'Workout progress report',
    ],
    conditions: [
      'The PT package is valid for 22 calendar days from the activation date.',
      'A total of 12 PT sessions must be completed within the validity period.',
      'Each session will be approximately 45–60 minutes.',
      'Sessions must be scheduled in advance with the assigned trainer.',
      'Missed sessions without prior notice will be considered consumed.',
      'Package extensions will not be permitted except in exceptional circumstances approved by management.',
      'Unused sessions will expire after the validity period.',
    ],
  },
];
