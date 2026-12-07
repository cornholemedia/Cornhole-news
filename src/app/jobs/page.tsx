import JobsListing, { jobsMetadata } from "@/app/jobs/listing";

// One day. Keep this number in step with DOCUMENT_REVALIDATE_SECONDS.
// Next.js only accepts a literal here. Approving or editing a job refreshes this path on demand.
export const revalidate = 86400;

export function generateMetadata() {
  return jobsMetadata(null);
}

export default function JobsPage() {
  return <JobsListing state={null} />;
}
