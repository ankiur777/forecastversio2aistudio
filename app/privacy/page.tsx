export default function PrivacyPage() {
  return (
    <div className="bg-background py-14"><div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
      <p className="text-xs font-semibold uppercase tracking-widest text-[#16875D] dark:text-[#2DBF91]">Legal</p><h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground">Privacy Policy</h1><p className="mt-2 text-xs text-muted-foreground">Last updated: December 2026</p>
      <div className="mt-8 space-y-7 text-sm leading-relaxed text-muted-foreground">
        <section><h2 className="text-base font-semibold text-foreground">1. Information We Collect</h2><p className="mt-2">When you register an agency workspace, submit a contact or demo enquiry, or sign in as an authorized employee, Vidhata Finance collects account details such as name, email address, mobile number, agency details, and operational CRM records entered by your team.</p></section>
        <section><h2 className="text-base font-semibold text-foreground">2. How Information Is Used</h2><p className="mt-2">Data is used strictly to operate the platform, deliver loan eligibility calculations, maintain CRM workflows, manage employee access, calculate reports, and respond to enquiries or support requests.</p></section>
        <section><h2 className="text-base font-semibold text-foreground">3. Borrower Records & Confidentiality</h2><p className="mt-2">Borrower documents, income information, and loan files remain within your workspace and are accessible only to authenticated users with matching permissions. Standard analytics exports exclude confidential customer contact numbers and PAN identifiers.</p></section>
        <section><h2 className="text-base font-semibold text-foreground">4. Data Protection & Access Controls</h2><p className="mt-2">Authentication is handled with hashed passwords inside Supabase Auth, and database operations are protected with server-side session checks and PostgreSQL Row Level Security policies.</p></section>
        <section><h2 className="text-base font-semibold text-foreground">5. Contact for Privacy Requests</h2><p className="mt-2">To request account correction, export, or removal of workspace data, submit a request through the Contact or Support form on this website.</p></section>
      </div>
    </div></div>
  );
}
