"use client";

import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ContactRequestSchema, type ContactRequest } from "@/lib/photography/contact";
import { CONTACT_EMAIL } from "@/lib/photography/site";

const PROJECT_TYPES = [
  ["car-photo", "Automotive photography"],
  ["portrait", "Portrait session"],
  ["auto-video", "Automotive video"],
  ["portrait-video", "Portrait videography"],
  ["wedding", "Wedding"],
  ["real-estate", "Real estate"],
  ["commercial", "Commercial"],
  ["editing", "Photo / video editing"],
  ["event", "Event coverage"],
  ["other", "Something else"],
];

function Field({ id, label, error, wide, children }: {
  id: string;
  label: string;
  error?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={wide ? "form-field form-wide" : "form-field"}>
      <label htmlFor={id}>{label}</label>
      {children}
      {error && <p id={`${id}-error`} className="form-error" role="alert">{error}</p>}
    </div>
  );
}

export function ContactForm() {
  const [status, setStatus] = useState<"idle" | "sending" | "success" | "error" | "rate-limited">("idle");
  const { register, handleSubmit, reset, formState: { errors } } = useForm<ContactRequest>({
    resolver: zodResolver(ContactRequestSchema),
    defaultValues: { name: "", email: "", message: "", phone: "", projectType: "car-photo", budget: "", website: "" },
  });

  function control(name: keyof ContactRequest) {
    return {
      ...register(name),
      id: name,
      "aria-invalid": errors[name] ? true : undefined,
      "aria-describedby": errors[name] ? `${name}-error` : undefined,
    };
  }

  async function onSubmit(data: ContactRequest) {
    setStatus("sending");
    try {
      const response = await fetch("/api/photography-contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (response.status === 429) {
        setStatus("rate-limited");
        return;
      }
      const result = await response.json();
      if (!response.ok || result.delivered !== true) {
        setStatus("error");
        return;
      }
      reset();
      setStatus("success");
    } catch {
      setStatus("error");
    }
  }

  return (
    <form className="contact-form" aria-label="Project inquiry" onSubmit={handleSubmit(onSubmit, () => setStatus("idle"))} noValidate>
      <div className="form-fields">
        <Field id="name" label="Name" error={errors.name?.message}>
          <input {...control("name")} type="text" autoComplete="name" required />
        </Field>
        <Field id="email" label="Email" error={errors.email?.message}>
          <input {...control("email")} type="email" autoComplete="email" required />
        </Field>
        <Field id="phone" label="Phone (optional)" error={errors.phone?.message}>
          <input {...control("phone")} autoComplete="tel" type="tel" />
        </Field>
        <Field id="projectType" label="Project type" error={errors.projectType?.message}>
          <select {...control("projectType")} required>
            {PROJECT_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </Field>
        <Field id="budget" label="Budget (optional)" error={errors.budget?.message}>
          <input {...control("budget")} type="text" />
        </Field>
        <Field id="message" label="Tell me about your project" error={errors.message?.message} wide>
          <textarea {...control("message")} rows={6} required />
        </Field>
      </div>
      <div hidden>
        <label htmlFor="website">Website</label>
        <input id="website" type="text" tabIndex={-1} autoComplete="off" {...register("website")} />
      </div>
      <div className="form-actions">
        <button className="action action-solid" type="submit" disabled={status === "sending"}>
          {status === "sending" ? "Sending…" : "Send message"}
        </button>
        <div className="form-feedback" role="status">
          {status === "success" && <p>Thanks. Your message was sent.</p>}
          {status === "rate-limited" && <p>Too many attempts. Try again later or email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p>}
          {status === "error" && <p>Your message couldn’t be sent. Try again or email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p>}
        </div>
      </div>
    </form>
  );
}
