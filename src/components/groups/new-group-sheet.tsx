"use client";

import * as React from "react";

import { useRouter } from "next/navigation";
import { Check, Loader2, Plus, X } from "@/components/icons";
import { toast } from "@/lib/toast";

import { createGroup } from "@/actions/groups";
import {
  ResponsiveSheet,
  SheetBody,
  SheetFooter,
} from "@/components/shared/responsive-sheet";
import { Button } from "@/components/ui/button";
import { FormRow } from "@/components/ui/form-row";
import { Input } from "@/components/ui/input";

/**
 * A new group: its name, what the others call you, and the people in it.
 * People are names here; each can claim theirs later by opening the invite
 * link, or stay a name if they do not use Paisa.
 */
export function NewGroupSheet({
  open,
  onOpenChange,
  myName: defaultMyName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The profile's name, to start with. */
  myName: string;
}) {
  const router = useRouter();
  const [name, setName] = React.useState("");
  const [myName, setMyName] = React.useState(defaultMyName);
  const [typed, setTyped] = React.useState("");
  const [people, setPeople] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<{
    message: string;
    field?: string;
  } | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setName("");
    setMyName(defaultMyName);
    setTyped("");
    setPeople([]);
    setError(null);
  }, [open, defaultMyName]);

  function addTyped(): string[] {
    const next = typed.trim();
    if (!next) return people;
    if (people.some((person) => person.toLowerCase() === next.toLowerCase())) {
      setTyped("");
      return people;
    }
    const list = [...people, next];
    setPeople(list);
    setTyped("");
    return list;
  }

  async function save() {
    // A name typed but not added is meant to be in the group.
    const names = addTyped();
    setSaving(true);
    setError(null);
    try {
      const result = await createGroup({ name, myName, names });
      if (!result.ok) {
        setError({ message: result.error, field: result.field });
        toast.error(result.error);
        return;
      }
      toast.success(`${name.trim()} is ready`);
      onOpenChange(false);
      router.push(`/groups/${result.data.groupId}`);
    } catch {
      const message = "Could not make the group. Check your connection.";
      setError({ message });
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  const fieldError = (field: string) =>
    error?.field === field ? error.message : undefined;

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="New group"
      description="A trip, a flat, a dinner: whoever shares the bills."
    >
      <SheetBody>
        <FormRow
          id="group-name"
          label="Name"
          required
          error={fieldError("name")}
        >
          {(props) => (
            <Input
              {...props}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Goa trip, Flat 4B…"
              autoComplete="off"
              maxLength={60}
            />
          )}
        </FormRow>

        <FormRow
          id="group-my-name"
          label="Your name in it"
          required
          error={fieldError("myName")}
        >
          {(props) => (
            <Input
              {...props}
              value={myName}
              onChange={(event) => setMyName(event.target.value)}
              autoComplete="off"
              maxLength={40}
            />
          )}
        </FormRow>

        <FormRow
          id="group-person"
          label="People"
          hint="They can join with the invite link later, or stay a name."
          error={fieldError("names")}
        >
          {(props) => (
            <div className="space-y-2">
              <div className="flex gap-2">
                <Input
                  {...props}
                  value={typed}
                  onChange={(event) => setTyped(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addTyped();
                    }
                  }}
                  placeholder="A name"
                  autoComplete="off"
                  maxLength={40}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="touch"
                  onClick={() => addTyped()}
                  disabled={!typed.trim()}
                >
                  <Plus className="size-4" aria-hidden="true" />
                  Add
                </Button>
              </div>
              {people.length > 0 ? (
                <ul
                  className="flex flex-wrap gap-1.5"
                  aria-label="People added"
                >
                  {people.map((person) => (
                    <li key={person}>
                      <span className="bg-surface-muted rounded-segment flex h-11 items-center gap-1 pr-1 pl-3.5 text-sm font-semibold">
                        {person}
                        <button
                          type="button"
                          aria-label={`Remove ${person}`}
                          onClick={() =>
                            setPeople((list) =>
                              list.filter((item) => item !== person),
                            )
                          }
                          className="hoverable:bg-hairline flex size-9 items-center justify-center rounded-full"
                        >
                          <X className="size-4" aria-hidden="true" />
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          )}
        </FormRow>

        {error && !error.field ? (
          <p role="alert" className="text-expense text-sm">
            {error.message}
          </p>
        ) : null}
      </SheetBody>

      <SheetFooter>
        <Button
          variant="outline"
          size="main"
          className="flex-1"
          onClick={() => onOpenChange(false)}
          disabled={saving}
        >
          Cancel
        </Button>
        <Button
          size="main"
          className="flex-1"
          disabled={saving || !name.trim() || !myName.trim()}
          onClick={() => void save()}
        >
          {saving ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Check className="size-4" aria-hidden="true" />
          )}
          Make the group
        </Button>
      </SheetFooter>
    </ResponsiveSheet>
  );
}
