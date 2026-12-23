import { labelForStatus } from "@/components/directory/statusTone";
import { useEffect, useState } from "react";
import type { VendorApplication } from "@/types";
import { DetailField, DetailFields, DetailSection } from "@/components/ui/DetailList";
import { getServiceCategories, type ServiceCategory } from "@/api/adminServicesApi";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { formatDateTime } from "@/utils/format";

function formatCoordinates(latitude?: number | null, longitude?: number | null) {
  if (latitude == null || longitude == null) {
    return "Not provided";
  }
  return `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
}

/** Where the work happens, in the reviewer's words rather than the column's. */
const LOCATION_MODE_LABELS: Record<string, string> = {
  provider: "Customers come to them",
  customer: "They travel to the customer",
  remote: "Online",
  agreed: "Agreed per job",
};

function listOrNone(values: string[], fallback: string) {
  return values.length > 0 ? values.join(", ") : fallback;
}

/**
 * Trade slugs as their real names.
 *
 * The application stores slugs, which is right — they are the join key to
 * `service_categories`. But `home-property-plumbing` is not what a reviewer
 * should have to read to decide whether someone is a plumber, so resolve them
 * against the taxonomy and fall back to the slug if the lookup is unavailable.
 */
function useTradeNames(slugs: string[]): string[] {
  const { token } = useAdminAuth();
  const [categories, setCategories] = useState<ServiceCategory[] | null>(null);

  useEffect(() => {
    if (!token || slugs.length === 0) return;
    let cancelled = false;
    getServiceCategories(token)
      .then((rows) => {
        if (!cancelled) setCategories(rows);
      })
      // A failed lookup shows slugs rather than hiding the trades entirely:
      // an unreadable answer still beats no answer in a review queue.
      .catch(() => {
        if (!cancelled) setCategories([]);
      });
    return () => {
      cancelled = true;
    };
  }, [token, slugs.length]);

  if (!categories) return slugs;
  const bySlug = new Map(categories.map((category) => [category.slug, category]));
  return slugs.map((slug) => {
    const category = bySlug.get(slug);
    if (!category) return slug;
    const parent = category.parentId
      ? categories.find((row) => row.id === category.parentId)
      : undefined;
    return parent ? `${parent.title}, ${category.title}` : category.title;
  });
}

function SocialLinkField({ label, value }: { label: string; value?: string | null }) {
  if (!value?.trim()) {
    return <DetailField label={label} value="Not provided" />;
  }

  return (
    <DetailField
      label={label}
      value={
        <a href={value} target="_blank" rel="noreferrer" className="break-all text-accent hover:underline">
          {value}
        </a>
      }
    />
  );
}

export function VendorApplicationDetails({ application }: { application: VendorApplication }) {
  const socialLinks = [
    { label: "Instagram", value: application.storeInstagramUrl },
    { label: "Facebook", value: application.storeFacebookUrl },
    { label: "TikTok", value: application.storeTiktokUrl },
    { label: "X / Twitter", value: application.storeTwitterUrl },
    { label: "Website", value: application.storeWebsiteUrl },
  ];

  const assets = [
    { label: "Logo image", value: application.logoImageUrl },
    { label: "Banner image", value: application.bannerImageUrl },
    { label: "Shop image", value: application.shopImageUrl },
  ];

  // A provider is reviewed on different evidence from a shop, so the section
  // only appears when there is something in it to review.
  const offersServices = application.offerings.includes("services");
  const tradeNames = useTradeNames(application.serviceCategoryIds);

  return (
    <div className="max-h-[70vh] space-y-6 overflow-y-auto pr-1">
      <DetailSection title="Applicant account" description="ODOS user tied to this submission.">
        <DetailFields columns={2}>
          <DetailField label="Full name" value={application.fullName} />
          <DetailField label="Email" value={application.email} />
          <DetailField label="User ID" value={application.userId} />
          <DetailField label="Application status" value={labelForStatus(application.status)} />
        </DetailFields>
      </DetailSection>

      <DetailSection title="Business details">
        <DetailFields columns={2}>
          <DetailField label="Business name" value={application.businessName} />
          <DetailField label="Business category" value={application.businessCategory} />
          <DetailField
            label="Business registration number"
            value={application.businessRegistrationNumber ?? "Not provided"}
          />
          <DetailField label="Ghana card number" value={application.ghanaCardNumber ?? "Not provided"} />
          <DetailField
            label="Business description"
            value={application.businessDescription}
            className="sm:col-span-2"
          />
        </DetailFields>
      </DetailSection>

      {offersServices && (
        <DetailSection
          title="Service provider details"
          description="What this applicant says they do, and the evidence for it. Approving grants them a provider store and queues it for verification."
        >
          <DetailFields columns={2}>
            <DetailField
              label="Trades"
              value={listOrNone(tradeNames, "None chosen")}
              className="sm:col-span-2"
            />
            <DetailField
              label="Where the work happens"
              value={listOrNone(
                application.serviceLocationModes.map((mode) => LOCATION_MODE_LABELS[mode] ?? mode),
                "Not stated",
              )}
            />
            <DetailField
              label="Can customers visit"
              value={
                application.hasPhysicalPremises === null ||
                application.hasPhysicalPremises === undefined
                  ? "Not asked"
                  : application.hasPhysicalPremises
                    ? "Yes, has premises"
                    : "No, works on the move"
              }
            />
            <DetailField
              label="Areas covered"
              value={listOrNone(application.serviceAreas, "None listed")}
              className="sm:col-span-2"
            />
            <DetailField
              label="Years of experience"
              value={
                application.yearsExperience === null || application.yearsExperience === undefined
                  ? "Not stated"
                  : `${application.yearsExperience}`
              }
            />
            <DetailField
              label="Certifications and training"
              value={listOrNone(application.qualifications, "None provided")}
              className="sm:col-span-2"
            />
          </DetailFields>

          <div className="mt-4">
            <p className="text-xs text-textMuted">Photos of their work</p>
            {application.portfolioImageUrls.length > 0 ? (
              <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {application.portfolioImageUrls.map((url, index) => (
                  <a key={url} href={url} target="_blank" rel="noreferrer">
                    <img
                      src={url}
                      alt={`Submitted work sample ${index + 1}`}
                      className="aspect-square w-full rounded-lg object-cover"
                    />
                  </a>
                ))}
              </div>
            ) : (
              <p className="mt-1 text-sm text-textMuted">No work photos submitted</p>
            )}
          </div>
        </DetailSection>
      )}

      <DetailSection title="Contact">
        <DetailFields>
          <DetailField label="Phone number" value={application.phoneNumber} />
        </DetailFields>
      </DetailSection>

      <DetailSection title="Store & location">
        <DetailFields columns={2}>
          <DetailField label="Store name" value={application.storeName} />
          <DetailField
            label="Market"
            value={
              application.marketId ??
              (offersServices && !application.offerings.includes("products")
                ? "Not applicable (service business)"
                : "No market selected")
            }
          />
          <DetailField label="Region" value={application.region} />
          <DetailField label="City" value={application.city} />
          <DetailField label="Store address" value={application.storeLocation ?? "Not provided"} />
          <DetailField
            label="Coordinates"
            value={formatCoordinates(application.storeLatitude, application.storeLongitude)}
          />
          <DetailField
            label="Store description"
            value={application.storeDescription ?? "No store description added"}
            className="sm:col-span-2"
          />
        </DetailFields>
      </DetailSection>

      <DetailSection title="Social links">
        <DetailFields columns={2}>
          {socialLinks.map((entry) => (
            <SocialLinkField key={entry.label} label={entry.label} value={entry.value} />
          ))}
        </DetailFields>
      </DetailSection>

      <DetailSection title="Uploaded assets">
        <ul className="space-y-4">
          {assets.map((asset) => (
            <li key={asset.label}>
              <p className="text-xs text-textMuted">{asset.label}</p>
              {asset.value ? (
                <img src={asset.value} alt={asset.label} className="mt-2 max-h-40 rounded-lg object-cover" />
              ) : (
                <p className="mt-1 text-sm text-textMuted">No image uploaded</p>
              )}
            </li>
          ))}
        </ul>
      </DetailSection>

      <DetailSection title="Review timeline">
        <DetailFields columns={2}>
          <DetailField label="Submitted" value={formatDateTime(application.submittedAt)} />
          <DetailField label="Last updated" value={formatDateTime(application.updatedAt)} />
          <DetailField
            label="Reviewed"
            value={application.reviewedAt ? formatDateTime(application.reviewedAt) : "Not reviewed yet"}
          />
          <DetailField label="Rejection reason" value={application.rejectionReason ?? "Not rejected"} />
        </DetailFields>
      </DetailSection>
    </div>
  );
}
