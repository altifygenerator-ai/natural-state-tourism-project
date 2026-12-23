// src/components/advertising/PartnerCTA.tsx
export default function PartnerCTA({report}:{report?:string}) {
  const contactHref=report&&report.length<=150?"/contact?report="+encodeURIComponent(report):"/contact";
  return (
    <section className="cta-section">
      <div className="cta-card">
        <p className="eyebrow-light">Interested In Partnering?</p>

        <h2 className="section-title-light">
          Let’s help more travelers discover your business.
        </h2>

        <p className="section-text-light centered">
          Reach out for featured placement opportunities, dedicated business
          spotlight pages, partnerships, or future regional sponsorship discussions.
        </p>

        <div className="hero-actions">
          <a href={contactHref} className="btn-gold">
            Send an Inquiry
          </a>
          <a href="mailto:naturalstatetourismproject@gmail.com" className="btn-gold">Email Us</a>
        </div>
      </div>
    </section>
  );
}