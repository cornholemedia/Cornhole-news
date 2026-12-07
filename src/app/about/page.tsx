import Link from "next/link";
import { createEditablePage } from "@/lib/editable-route";

function AboutFaqLink() {
  return (
    <p className="mt-6 text-[15px] leading-relaxed">
      Common questions are answered on the <Link href="/faq" className="hover:underline">FAQ</Link>.
    </p>
  );
}

const page = createEditablePage("about", AboutFaqLink);

// One day. Keep this number in step with DOCUMENT_REVALIDATE_SECONDS.
// Next.js only accepts a literal here.
export const revalidate = 86400;
export const generateMetadata = page.generateMetadata;
export default page.Page;
