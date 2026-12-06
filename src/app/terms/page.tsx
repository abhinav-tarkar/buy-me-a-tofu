import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { contactEmail } from "@/lib/env";

export const metadata: Metadata = { title: "Terms of use" };

export default function TermsPage() {
  const email = contactEmail();
  return (
    <LegalPage title="Terms of use" updated="6 December 2026">
      <p>
        These terms are a starting template for operators of a Buy Me a Tofu instance and are not legal advice. Have
        them reviewed by a lawyer before launching publicly.
      </p>
      <h2>1. The service</h2>
      <p>
        Buy Me a Tofu lets creators publish a page and receive voluntary contributions (&quot;tofus&quot;) from supporters.
        Contributions are gifts of support and do not buy goods or services from the platform.
      </p>
      <h2>2. Fees</h2>
      <ul>
        <li><strong>Platform fee: zero.</strong> This platform does not charge creators or supporters.</li>
        <li>
          <strong>Payment gateway fees</strong> (for example Razorpay&apos;s standard fee, typically 2% + 18% GST) are charged by
          the gateway and deducted from the amount the creator receives. Supporters pay exactly the amount shown at checkout.
          The estimated fee is displayed on the payment form before paying.
        </li>
        <li>Direct UPI payments carry no fees from this platform.</li>
      </ul>
      <h2>3. Where the money goes</h2>
      <p>
        Payments go directly to the creator&apos;s own payment gateway account or UPI ID. The platform never receives,
        holds or transfers creators&apos; funds. Direct-UPI payments are confirmed manually by the creator and are not
        verified by a payment gateway.
      </p>
      <h2>4. Creator responsibilities</h2>
      <ul>
        <li>Complete your payment gateway&apos;s KYC and comply with its terms.</li>
        <li>Report income and pay any applicable taxes.</li>
        <li>Handle refund requests from your own gateway dashboard.</li>
        <li>Only use content you own or have permission to use, and do not impersonate anyone.</li>
      </ul>
      <h2>5. Prohibited use</h2>
      <p>
        No fraud, scams, money laundering, illegal goods or services, hate speech, harassment, sexual content involving
        minors, or impersonation. We may suspend pages that break these rules. Report a page using the link on it.
      </p>
      <h2>6. Refunds</h2>
      <p>
        Contributions are voluntary and generally non-refundable. Refunds, if any, are issued by the creator through
        their gateway. Keep your transaction reference for any dispute.
      </p>
      <h2>7. No warranty</h2>
      <p>
        The software is open source and provided &quot;as is&quot; under the MIT License, without warranty of any kind. To the
        extent permitted by law, the operator is not liable for indirect or consequential losses.
      </p>
      <h2>8. Contact</h2>
      <p>
        Questions: <a className="text-primary underline" href={`mailto:${email}`}>{email}</a>. If these terms are translated,
        the English version prevails.
      </p>
    </LegalPage>
  );
}
