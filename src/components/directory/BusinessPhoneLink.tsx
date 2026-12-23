import ReportingLink from "./ReportingLink";
export default function BusinessPhoneLink({ businessId, phone }: { businessId: string; phone: string }) {
  const dial = phone.replace(/[^0-9+]/g, "");
  return <ReportingLink businessId={businessId} placement="business-profile" event="phone_click" href={"tel:" + dial} className="inline-block rounded-full border border-[#cbd5c5] px-5 py-3 text-sm font-bold text-[#183527]">
    Call {phone}
  </ReportingLink>;
}
