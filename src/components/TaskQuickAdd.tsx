"use client";

import { useRef } from "react";
import { Plus } from "lucide-react";
import { SubmitButton } from "@/components/forms";

export function TaskQuickAdd({
  action,
  projectId,
  clientId,
  compact = false,
  clients,
}: {
  action: (formData: FormData) => Promise<void>;
  projectId?: string;
  clientId?: string;
  compact?: boolean;
  clients?: Array<{ id: string; name: string }>;
}) {
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <form
      ref={formRef}
      action={async (formData) => {
        await action(formData);
        formRef.current?.reset();
      }}
      className="flex flex-col gap-2 border-t border-slate-100 p-4 sm:flex-row"
    >
      {projectId ? <input type="hidden" name="projectId" value={projectId} /> : null}
      {clientId ? <input type="hidden" name="clientId" value={clientId} /> : null}
      <input
        name="title"
        required
        placeholder="Add a task…"
        className="input flex-1"
      />
      {clients && clients.length > 0 ? (
        <select name="clientId" defaultValue="" className="input sm:w-40">
          <option value="">No client</option>
          {clients.map((client) => (
            <option key={client.id} value={client.id}>
              {client.name}
            </option>
          ))}
        </select>
      ) : null}
      {!compact ? (
        <>
          <select name="priority" defaultValue="medium" className="input sm:w-32">
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
          <input type="date" name="dueDate" className="input sm:w-40" />
        </>
      ) : null}
      <SubmitButton className="btn-secondary shrink-0" pendingText="Adding…">
        <Plus className="h-4 w-4" /> Add
      </SubmitButton>
    </form>
  );
}
