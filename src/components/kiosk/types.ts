import type { PlanDTO } from '@/lib/plan';
import type { AppSettings } from '@/lib/settings-schema';

export interface KioskConfig {
  branding: {
    gymName: string; logoUrl: string | null; primaryColor: string; secondaryColor: string; welcomeHeadline: string; welcomeMessage: string;
    address: string; contactPhone: string; membershipCardNote: string; promoTitle: string; promoTagline: string;
  };
  formFields: AppSettings['formFields'];
  kiosk: AppSettings['kiosk'];
  minors: AppSettings['minors'];
  enquiryRequiresTerms: boolean;
  leadSources: string[];
  demoMode: boolean;
  referencePrefix: string;
  plans: PlanDTO[];
  terms: { id: string; version: string; title: string; content: string; effectiveDate: string; isDemo: boolean } | null;
  termsConfigured: boolean;
}

export type Gender = 'MALE' | 'FEMALE';

export interface Details {
  fullName: string; phone: string; gender: Gender | ''; email: string; dateOfBirth: string; address: string;
  emergencyContactName: string; emergencyContactPhone: string; emergencyContactRelation: string;
}
export const EMPTY_DETAILS: Details = {
  fullName: '', phone: '', gender: '', email: '', dateOfBirth: '', address: '', emergencyContactName: '', emergencyContactPhone: '', emergencyContactRelation: '',
};

/** The "Tell us about your requirement" enquiry form. */
export interface Requirement { planId: string; wantsPT: 'yes' | 'no' | ''; leadSource: string; comments: string }
export const EMPTY_REQUIREMENT: Requirement = { planId: '', wantsPT: '', leadSource: '', comments: '' };

export interface Guardian { name: string; phone: string; consent: boolean }

export interface Continuation {
  token: string;
  enquiryReference: string;
  firstName: string;
  interestedPlanId: string | null;
  wantsPersonalTraining: boolean;
  previousPrice: { planName: string; payablePaise: number } | null;
  currentPrice: { planName: string; payablePaise: number } | null;
  planNoLongerAvailable: boolean;
  termsAcceptanceRequired: boolean;
  termsReason: string;
}

export type Flow = 'join' | 'enquiry' | 'continue';
export type Screen = 'welcome' | 'plans' | 'requirement' | 'details' | 'review' | 'terms' | 'payment' | 'enquiryDone' | 'lookup';

export const isPT = (p: PlanDTO | null | undefined) => p?.category === 'PERSONAL_TRAINING';
