import { useEffect } from "react";
import { FeedbackTracker } from "feedback-tracker/react";
import { FEEDBACK_INBOX, registerFeedback } from "@/lib/feedback";
import { useSolid } from "@/lib/solid-context";

// The form lives in a shadow root and has no other way to set these: the button lies below the gallery's panels
// and dialogs, the open form above everything, and phones show only the icon so that less of the page is covered.
const STYLE = `
  .trigger { z-index: 25; font-weight: 500; box-shadow: 0 4px 14px rgba(0,0,0,.18); }
  .trigger::before { display: none; }
  .trigger:focus-visible { outline: 2px solid hsl(var(--ring)); outline-offset: 2px; }
  .backdrop { z-index: 60; }
  .panel { border: 1px solid var(--ft-border); }
  button, input, textarea { font-family: inherit; }
  @media (max-width: 767px) { .trigger { bottom: 16px; right: 16px; padding: 14px; } .trigger-label { display: none; } }
  @media print { .trigger { display: none; } }`;

/** "Send feedback" on every page. */
export default function Feedback() {
  const { webId } = useSolid();
  useEffect(() => {
    void registerFeedback();
    void customElements.whenDefined("feedback-tracker").then(() => {
      const root = document.querySelector("feedback-tracker")?.shadowRoot;
      if (!root || root.querySelector("style[data-gallery]")) return;
      const style = document.createElement("style");
      style.dataset.gallery = "";
      style.textContent = STYLE;
      root.append(style);
    });
  }, []);
  return (
    <FeedbackTracker adapter="ldn" inbox={FEEDBACK_INBOX} collectEmail label="Send feedback">
      <p slot="auth" className="mb-3 break-words text-sm">
        {webId ? `Sent with your WebID ${webId}` : "Sent without your name"}, together with the page address, your browser and your language. Only the gallery’s owner can read it.
      </p>
    </FeedbackTracker>
  );
}
