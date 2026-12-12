import { getSettings } from '../settings';
import { listActivePlans } from './plans';
import { getUsableTerms, getActiveTerms } from './terms';

/** Public configuration for the kiosk. Contains no customer data. */
export async function getKioskConfig() {
  const s = await getSettings();
  const [plans, usable, active] = await Promise.all([listActivePlans(), getUsableTerms(), getActiveTerms()]);
  return {
    branding: {
      gymName: s.gymName,
      logoUrl: s.logoFile ? `/api/files/branding/${s.logoFile}` : null,
      primaryColor: s.primaryColor,
      secondaryColor: s.secondaryColor,
      welcomeHeadline: s.welcomeHeadline,
      welcomeMessage: s.welcomeMessage,
      address: s.address,
      contactPhone: s.contactPhone,
      membershipCardNote: s.membershipCardNote,
      offerTitle: s.offerTitle,
      homeImageUrls: s.homeImages.map((n) => `/api/files/branding/${n}`),
      offerBanner: s.offerBanner,
    },
    formFields: s.formFields,
    kiosk: s.kiosk,
    minors: s.minors,
    enquiryRequiresTerms: s.enquiry.requireTermsAcceptance,
    demoMode: s.demoMode,
    referencePrefix: s.referencePrefix,
    plans: plans.filter((p) => p.category === 'MEMBERSHIP'),
    ptPlans: plans.filter((p) => p.category === 'PERSONAL_TRAINING'),
    terms: usable ? { id: usable.id, version: usable.version, title: usable.title, content: usable.content, effectiveDate: usable.effectiveDate, isDemo: usable.isDemo } : null,
    // Shown on enquiries even when registration is blocked (e.g. demo terms on a production install).
    termsConfigured: !!active,
  };
}
