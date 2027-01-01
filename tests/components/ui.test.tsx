import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  Alert,
  BackButton,
  Button,
  buttonVariants,
  CloseButton,
  ConfirmDialog,
  EmptyState,
  FormField,
  Input,
  Label,
  Modal,
  RatingSlider,
  SegmentedTabs,
  Toast,
  CustomDropdown,
} from "@/components/ui";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    back: vi.fn(),
    push: vi.fn(),
  }),
}));

describe("Reusable UI Components", () => {
  describe("Input", () => {
    it("renders default neo-brutalist styling", () => {
      const html = renderToStaticMarkup(<Input placeholder="Enter text" />);
      expect(html).toContain('placeholder="Enter text"');
      expect(html).toContain("border-black");
      expect(html).toContain("shadow-[3px_3px_0px_0px_#000]");
    });

    it("renders compact size and error styling", () => {
      const html = renderToStaticMarkup(
        <Input sizeVariant="sm" hasError placeholder="Error field" />
      );
      expect(html).toContain("border-red-600");
      expect(html).toContain("bg-red-50");
      expect(html).toContain('aria-invalid="true"');
      expect(html).toContain("text-base");
    });
  });

  describe("Label", () => {
    it("renders required indicator when specified", () => {
      const html = renderToStaticMarkup(
        <Label htmlFor="test-id" required>
          Username
        </Label>
      );
      expect(html).toContain("Username");
      expect(html).toContain("*");
      expect(html).toContain('for="test-id"');
    });
  });

  describe("FormField", () => {
    it("renders label, child input, and hint", () => {
      const html = renderToStaticMarkup(
        <FormField id="email-field" label="Email Address" hint="We will not spam you">
          <Input id="email-field" type="email" />
        </FormField>
      );
      expect(html).toContain("Email Address");
      expect(html).toContain("We will not spam you");
      expect(html).toContain('id="email-field-hint"');
    });

    it("renders error with role alert", () => {
      const html = renderToStaticMarkup(
        <FormField id="email-field" label="Email Address" error="Email is invalid">
          <Input id="email-field" type="email" hasError />
        </FormField>
      );
      expect(html).toContain('role="alert"');
      expect(html).toContain("Email is invalid");
      expect(html).toContain('id="email-field-error"');
    });
  });

  describe("Alert", () => {
    it("renders danger alert with role alert", () => {
      const html = renderToStaticMarkup(
        <Alert variant="danger" title="Error Occurred">
          Something went wrong.
        </Alert>
      );
      expect(html).toContain('role="alert"');
      expect(html).toContain("Error Occurred");
      expect(html).toContain("Something went wrong.");
      expect(html).toContain("bg-danger");
    });

    it("renders success and warning variants", () => {
      const successHtml = renderToStaticMarkup(
        <Alert variant="success">Saved successfully!</Alert>
      );
      expect(successHtml).toContain("bg-accent");

      const warningHtml = renderToStaticMarkup(
        <Alert variant="warning">Session is finishing soon.</Alert>
      );
      expect(warningHtml).toContain("bg-warning");
    });
  });

  describe("Modal", () => {
    it("returns null when isOpen is false", () => {
      const html = renderToStaticMarkup(
        <Modal isOpen={false} onClose={() => {}}>
          <p>Hidden Content</p>
        </Modal>
      );
      expect(html).toBe("");
    });

    it("renders dialog with title, description, and close button when open", () => {
      const html = renderToStaticMarkup(
        <Modal
          isOpen={true}
          onClose={() => {}}
          title="Session Details"
          description="View active courts and players"
        >
          <p>Modal Body</p>
        </Modal>
      );
      expect(html).toContain('role="dialog"');
      expect(html).toContain('aria-modal="true"');
      expect(html).toContain("Session Details");
      expect(html).toContain("View active courts and players");
      expect(html).toContain("Modal Body");
      expect(html).toContain('aria-label="Close dialog"');
      expect(html).toContain("h-9 w-9");
      expect(html).toContain("before:-inset-1");
      expect(html).toContain("<svg");
      expect(html).not.toContain("shadow-[8px_8px_0px_0px_#000]");
    });
  });

  describe("ConfirmDialog", () => {
    it("renders confirmation title, message, and action buttons", () => {
      const html = renderToStaticMarkup(
        <ConfirmDialog
          isOpen={true}
          onClose={() => {}}
          onConfirm={() => {}}
          title="Delete Player"
          description="Are you sure you want to delete this player?"
          confirmText="Yes, Delete"
          cancelText="No, Keep"
          confirmVariant="danger"
        />
      );
      expect(html).toContain('role="alertdialog"');
      expect(html).toContain("Delete Player");
      expect(html).toContain("Are you sure you want to delete this player?");
      expect(html).toContain("Yes, Delete");
      expect(html).toContain("No, Keep");
    });
  });

  describe("EmptyState", () => {
    it("renders dashed container with title and description", () => {
      const html = renderToStaticMarkup(
        <EmptyState
          title="No Sessions Found"
          description="Start your first session to track matches."
          action={<button type="button">Create Session</button>}
        />
      );
      expect(html).toContain("border-dashed");
      expect(html).toContain("No Sessions Found");
      expect(html).toContain("Start your first session to track matches.");
      expect(html).toContain("Create Session");
    });
  });

  describe("BackButton", () => {
    it("renders accessible back navigation button with chevron icon", () => {
      const html = renderToStaticMarkup(<BackButton label="Custom Back" />);
      expect(html).toContain("Custom Back");
      expect(html).toContain("<svg");
      expect(html).toContain('aria-label="Go back"');
    });

    it("supports custom ariaLabel and href as Link", () => {
      const html = renderToStaticMarkup(
        <BackButton
          href="/g/group_1"
          label="Group"
          ariaLabel="Return to group dashboard"
        />
      );
      expect(html).toContain("Group");
      expect(html).toContain('href="/g/group_1"');
      expect(html).toContain('aria-label="Return to group dashboard"');
    });

    it("renders button with custom onClick handler", () => {
      const handleClick = vi.fn();
      const html = renderToStaticMarkup(
        <BackButton onClick={handleClick} ariaLabel="Go back" />
      );
      expect(html).toContain("Back");
      expect(html).toContain('aria-label="Go back"');
    });

    it("appends custom className without losing base 44px classes", () => {
      const customHtml = renderToStaticMarkup(
        <BackButton href="/g/group_1" className="custom-extra" />
      );
      expect(customHtml).toContain("min-h-11");
      expect(customHtml).toContain("custom-extra");
      expect(customHtml).toContain("<svg");
    });
  });

  describe("Button & buttonVariants", () => {
    it("renders canonical primary, dark, danger, and icon button styles without transition-all", () => {
      const primaryHtml = renderToStaticMarkup(<Button>Save</Button>);
      expect(primaryHtml).toContain("bg-accent");
      expect(primaryHtml).toContain("hover:bg-accent-hover");
      expect(primaryHtml).not.toContain("transition-all");

      const darkClass = buttonVariants({ variant: "dark", size: "lg" });
      expect(darkClass).toContain("bg-black text-white");
      expect(darkClass).toContain("min-h-[52px]");

      const iconClass = buttonVariants({ variant: "icon", size: "icon" });
      expect(iconClass).toContain("w-11 h-11");
      expect(iconClass).toContain("shadow-[2px_2px_0px_0px_#000]");

      const smallSecondaryClass = buttonVariants({ variant: "secondary", size: "sm" });
      expect(smallSecondaryClass).toContain("shadow-[2px_2px_0px_0px_#000]");
      expect(smallSecondaryClass).not.toContain("shadow-[4px_4px_0px_0px_#000]");
    });
  });

  describe("SegmentedTabs", () => {
    it("renders white bordered container with lime active tab and aria-selected states", () => {
      const html = renderToStaticMarkup(
        <SegmentedTabs
          ariaLabel="Training sections"
          value="training"
          onChange={() => {}}
          items={[
            { value: "training", label: "Your Training", testId: "tab-your-training" },
            { value: "library", label: "Drill Library", testId: "tab-drill-library" },
          ]}
        />
      );
      expect(html).toContain('role="tablist"');
      expect(html).not.toContain("shadow-[3px_3px_0px_0px_#000]");
      expect(html).toContain('aria-selected="true"');
      expect(html).toContain('aria-selected="false"');
      expect(html).toContain("bg-accent text-black border-2 border-black");
    });

    it("renders compact sm size variant", () => {
      const html = renderToStaticMarkup(
        <SegmentedTabs
          ariaLabel="Match format"
          size="sm"
          value="doubles"
          onChange={() => {}}
          items={[
            { value: "doubles", label: "2v2" },
            { value: "singles", label: "1v1" },
          ]}
        />
      );
      expect(html).toContain("rounded-xl p-0.5");
      expect(html).toContain("min-h-7 rounded-[9px] py-1 px-2.5 text-xs");
    });
  });

  describe("RatingSlider", () => {
    it("renders slider with floating value box, ticks, and description with touch-pan-y for scroll safety", () => {
      const html = renderToStaticMarkup(
        <RatingSlider
          value={3.5}
          onChange={() => {}}
          label="Starting Rating"
          dataTestId="test-rating-slider"
        />
      );
      expect(html).toContain("Starting Rating");
      expect(html).toContain("3.50");
      expect(html).toContain('data-testid="test-rating-slider"');
      expect(html).toContain('data-testid="rating-tick-2"');
      expect(html).toContain('data-testid="rating-tick-6"');
      expect(html).toContain("Advanced Intermediate");
      expect(html).toContain("touch-pan-y");
      expect(html).not.toContain("touch-none");
    });
  });

  describe("Toast", () => {
    it("renders uniform neobrutalist toast styling", () => {
      const html = renderToStaticMarkup(
        <Toast>Saved successfully!</Toast>
      );
      expect(html).toContain("bg-accent");
      expect(html).toContain("border-2 border-black");
      expect(html).toContain("rounded-xl");
      expect(html).toContain("shadow-[3px_3px_0px_0px_#000]");
      expect(html).toContain("Saved successfully!");
      expect(html).toContain('role="status"');
    });

    it("renders visual loader progress bar along bottom with duration styling", () => {
      const html = renderToStaticMarkup(
        <Toast duration={4000}>Saved successfully!</Toast>
      );
      expect(html).toContain('data-testid="toast-progress-track"');
      expect(html).toContain('data-testid="toast-progress-bar"');
      expect(html).toContain("animation-duration:4000ms");
      expect(html).toContain('aria-hidden="true"');
    });

    it("does not render progress bar when duration is 0", () => {
      const html = renderToStaticMarkup(
        <Toast duration={0}>Persistent notice</Toast>
      );
      expect(html).not.toContain('data-testid="toast-progress-track"');
      expect(html).not.toContain('data-testid="toast-progress-bar"');
    });

    it("renders unboxed little black x dismiss button when onDismiss provided", () => {
      const html = renderToStaticMarkup(
        <Toast onDismiss={() => {}}>Game submitted!</Toast>
      );
      expect(html).toContain('aria-label="Dismiss"');
      expect(html).toContain("bg-transparent");
      expect(html).toContain("border-0");
      expect(html).toContain("shadow-none");
      // Must not have a boxed button around the x
      expect(html).not.toContain("bg-white rounded px-2");
      expect(html).not.toContain("border border-black bg-white");
      expect(html).not.toContain("shadow-[1px_1px_0px_0px_#000]");
      expect(html).not.toContain("<span>Dismiss</span>");
    });
  });

  describe("CustomDropdown", () => {
    const sampleOptions = [
      { value: "male", label: "Male" },
      { value: "female", label: "Female" },
    ];

    it("renders trigger button with label and chevron with tight spacing", () => {
      const html = renderToStaticMarkup(
        <CustomDropdown
          id="test-gender-dropdown"
          ariaLabel="Select Gender"
          value="male"
          onChange={() => {}}
          options={sampleOptions}
          sizeVariant="sm"
        />
      );

      // Trigger button
      expect(html).toContain('aria-haspopup="listbox"');
      expect(html).toContain('aria-label="Select Gender"');
      expect(html).toContain("Male");
      expect(html).toContain("gap-2");
      expect(html).toContain("border-2");
      expect(html).toContain("border-black");

      // Underlying select for compatibility
      expect(html).toContain('id="test-gender-dropdown"');
      expect(html).toContain('value="male"');
      expect(html).toContain('value="female"');
      expect(html).toContain("Female");
    });

    it("renders compact xs size variant styling", () => {
      const html = renderToStaticMarkup(
        <CustomDropdown
          id="compact-dropdown"
          value="female"
          onChange={() => {}}
          options={sampleOptions}
          sizeVariant="xs"
        />
      );

      expect(html).toContain("gap-1.5");
      expect(html).toContain("shadow-[1px_1px_0px_0px_#000]");
      expect(html).toContain("Female");
    });
  });

  describe("CloseButton", () => {
    it("renders canonical 36x36 bordered white close button with 44x44 touch target and XIcon", () => {
      const html = renderToStaticMarkup(
        <CloseButton
          onClick={() => {}}
          ariaLabel="Close test dialog"
          data-testid="test-close-btn"
          className="absolute top-4 right-4"
        />
      );

      expect(html).toContain('aria-label="Close test dialog"');
      expect(html).toContain('data-testid="test-close-btn"');
      expect(html).toContain("h-9 w-9");
      expect(html).toContain("before:-inset-1");
      expect(html).toContain("rounded-full");
      expect(html).toContain("border-2 border-black bg-white");
      expect(html).toContain("shadow-[2px_2px_0px_0px_#000]");
      expect(html).toContain("absolute top-4 right-4");
      expect(html).toContain("<svg");
    });

    it("adds relative positioning when no position class is passed", () => {
      const html = renderToStaticMarkup(
        <CloseButton onClick={() => {}} ariaLabel="Close" />
      );

      expect(html).toContain("relative flex h-9 w-9");
    });
  });
});

