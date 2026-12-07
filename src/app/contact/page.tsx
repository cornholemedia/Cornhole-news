import ContactForm from "@/components/ContactForm";
import { createEditablePage } from "@/lib/editable-route";

const page = createEditablePage("contact", ContactForm);

// One day. Keep this number in step with DOCUMENT_REVALIDATE_SECONDS.
// Next.js only accepts a literal here.
export const revalidate = 86400;
export const generateMetadata = page.generateMetadata;
export default page.Page;
