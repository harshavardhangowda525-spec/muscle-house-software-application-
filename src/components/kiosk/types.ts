import type { PlanDTO } from '@/lib/plan';
import type { AppSettings } from '@/lib/settings-schema';

export interface KioskConfig {
  branding: {
    gymName: string; logoUrl: string | null; primaryColor: string; secondaryColor: string; welcomeHeadline: string; welcomeMessage: string;
    address: string; contactPhone: string; membershipCardNote: string; offerTitle: string; offerBanner: string; homeImageUrls: string[];
  };
  formFields: AppSettings['formFields'];
  kiosk: AppSettings['kiosk'];
  minors: AppSettings['minors'];
  enquiryRequiresTerms: boolean;
  demoMode: boolean;
  referencePrefix: string;
  plans: PlanDTO[];
  ptPlans: PlanDTO[];
  terms: { id: string; version: string; title: string; content: string; effectiveDate: string; isDemo: boolean } | null;
  termsConfigured: boolean;
}

export interface Details {
  fullName: string; phone: string; email: string; dateOfBirth: string; address: string; emergencyContactName: string; emergencyContactPhone: string;
  emergencyContactRelation: string; gender: '' | 'MALE' | 'FEMALE';
}
export const EMPTY_DETAILS: Details = { fullName: '', phone: '', email: '', dateOfBirth: '', address: '', emergencyContactName: '', emergencyContactPhone: '', emergencyContactRelation: '', gender: '' };

export interface EnquiryForm {
  fullName: string; phone: string; planId: string; leadSource: string; gender: '' | 'MALE' | 'FEMALE'; wantsPersonalTraining: '' | 'YES' | 'NO'; comments: string;
}
export const EMPTY_ENQUIRY: EnquiryForm = { fullName: '', phone: '', planId: '', leadSource: '', gender: '', wantsPersonalTraining: '', comments: '' };

export interface Guardian { name: string; phone: string; consent: boolean }

export interface Continuation {
  token: string;
  enquiryReference: string;
  firstName: string;
  enquiredOn: string;
  wantsPersonalTraining: boolean | null;
  comments: string | null;
  interestedPlanId: string | null;
  previousPrice: { planName: string; payablePaise: number } | null;
  currentPrice: { planName: string; payablePaise: number } | null;
  planNoLongerAvailable: boolean;
  termsAcceptanceRequired: boolean;
  termsReason: string;
}

export type Flow = 'join' | 'enquiry' | 'continue';
export type Screen =
  | 'welcome' | 'plans'
  | 'enquiryForm' | 'enquiryReview' | 'enquiryDone'
  | 'details' | 'review' | 'terms' | 'payment'
  | 'lookup' | 'continueSummary';
