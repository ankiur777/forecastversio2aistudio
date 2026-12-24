export type AiPriorityLevel = 'Hot' | 'Warm' | 'Cold';

export type LeadPriorityItem = {
  lead_id: string;
  customer_name: string;
  loan_category: string;
  required_loan_amount: number;
  current_priority: string;
  ai_priority: AiPriorityLevel;
  score: number;
  reason: string;
  recommended_next_action: string;
  signals: string[];
};

export type LeadPrioritizationResult = {
  analyzed_at: string;
  cached: boolean;
  total_analyzed: number;
  counts: { Hot: number; Warm: number; Cold: number };
  items: LeadPriorityItem[];
};

export type EnquirySummaryResult = {
  lead_id: string;
  customer_name: string;
  generated_at: string;
  cached: boolean;
  customer_requirement: string;
  loan_type_and_amount: string;
  key_concerns: string[];
  customer_interest: string;
  missing_information: string[];
  next_action: string;
  interaction_counts: {
    calls: number;
    meetings: number;
    notes: number;
    pending_followups: number;
    documents: number;
    applications: number;
  };
};

export type FollowUpChannel = 'whatsapp' | 'sms' | 'email';

export type FollowUpScenario =
  | 'first_enquiry'
  | 'document_reminder'
  | 'application_update'
  | 'general_followup'
  | 'sanction_update'
  | 'disbursement_communication';

export const FOLLOW_UP_SCENARIO_LABELS: Record<FollowUpScenario, string> = {
  first_enquiry: 'First Enquiry',
  document_reminder: 'Document Reminder',
  application_update: 'Application Update',
  general_followup: 'Follow-up',
  sanction_update: 'Sanction Update',
  disbursement_communication: 'Disbursement Update',
};

export type FollowUpDraftResult = {
  lead_id: string;
  channel: FollowUpChannel;
  scenario: FollowUpScenario;
  subject: string | null;
  message: string;
  notes: string[];
  cached: boolean;
  generated_at: string;
};

export type EligibilityAssistantResult = {
  generated_at: string;
  cached: boolean;
  metrics: {
    monthly_income: number;
    existing_emi: number;
    foir_current_pct: number;
    foir_projected_pct: number;
    disposable_income: number;
    repayment_capacity_monthly: number;
    estimated_emi_at_required: number;
    max_affordable_loan: number;
    dti_current_pct: number;
    ltv_pct: number | null;
  };
  income_assessment: string;
  emi_and_foir_note: string;
  eligible_amount_summary: string;
  missing_documents: string[];
  missing_data_fields: string[];
  potential_issues: string[];
  next_steps: string[];
  disclaimer: string;
};

export type LenderExplanationItem = {
  lender_name: string;
  product_name: string;
  eligibility_status: string;
  suitability_score: number;
  interest_rate_display: string;
  processing_fee_display: string;
  max_eligible_amount: number;
  estimated_emi: number;
  verification_status: string;
  last_verified_at: string | null;
  why_matches: string;
  key_criteria: string[];
  missing_requirements: string[];
  outdated_or_unavailable_note: string | null;
};

export type LenderRecommendationsResult = {
  generated_at: string;
  cached: boolean;
  summary: string;
  recommendations: LenderExplanationItem[];
  alternative_lenders: { lender_name: string; product_name: string; reason: string }[];
  unavailable_data_notes: string[];
  disclaimer: string;
};

export type BusinessSummaryResult = {
  generated_at: string;
  cached: boolean;
  range_label: string;
  executive_summary: string;
  highlights: {
    leads_and_conversions: string;
    applications_and_disbursements: string;
    revenue_and_commissions: string;
    pending_applications: string;
    business_growth: string;
  };
  important_issues: string[];
  suggested_actions: string[];
};

export type SalesAnalysisItem = {
  employee_id: string;
  employee_name: string;
  role: string;
  leads_assigned: number;
  lead_conversion_pct: number;
  applications: number;
  disbursements: number;
  disbursement_amount: number;
  monthly_target: number;
  target_achievement_pct: number | null;
  followup_efficiency_note: string;
  strength: string;
  improvement_area: string;
};

export type SalesAnalysisResult = {
  generated_at: string;
  cached: boolean;
  range_label: string;
  team_summary: string;
  top_insights: string[];
  employees: SalesAnalysisItem[];
  recommended_coaching_actions: string[];
};

export type NlSearchFilterSpec = {
  entity: 'leads' | 'applications';
  created_period?: 'today' | 'this_week' | 'this_month' | 'last_month' | 'all';
  priority?: 'Hot' | 'Warm' | 'Cold' | 'Urgent';
  loan_category?: string;
  status?: string;
  pending_documents?: boolean;
  assigned_to_me?: boolean;
  pending_days_gt?: number;
  followups_due?: 'today' | 'overdue' | 'upcoming';
  search_text?: string;
  limit?: number;
};

export type NlSearchLeadRow = {
  id: string;
  customer_name: string;
  loan_category: string;
  required_loan_amount: number;
  priority: string;
  status: string;
  next_follow_up_date: string | null;
  city: string | null;
  assigned_name: string | null;
  created_at: string;
};

export type NlSearchApplicationRow = {
  id: string;
  lead_id: string;
  customer_name: string;
  bank_name: string;
  product_name: string | null;
  application_status: string;
  applied_amount: number | null;
  disbursement_status: string;
  pending_days: number;
  created_at: string;
};

export type NlSearchResult = {
  query: string;
  interpreted_summary: string;
  applied_filters: NlSearchFilterSpec;
  entity: 'leads' | 'applications';
  total: number;
  leads: NlSearchLeadRow[];
  applications: NlSearchApplicationRow[];
  scope_note: string;
};
