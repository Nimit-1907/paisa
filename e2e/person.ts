import { anonClient } from "./cleanup";
import { emailedCode } from "./mailpit";

/** A second person: signed up, confirmed and named, ready to sign in. */
export async function makePerson(
  email: string,
  password: string,
  name: string,
) {
  const person = anonClient();
  const { error } = await person.auth.signUp({ email, password });
  if (error) throw new Error(`${name}'s signup: ${error.message}`);
  const confirmed = await person.auth.verifyOtp({
    email,
    token: await emailedCode(email),
    type: "email",
  });
  if (confirmed.error)
    throw new Error(`${name}'s code: ${confirmed.error.message}`);

  const signedIn = await person.auth.signInWithPassword({ email, password });
  if (signedIn.error)
    throw new Error(`${name}'s sign-in: ${signedIn.error.message}`);
  // Past onboarding, which only asks for a name.
  const named = await person
    .from("profiles")
    .update({ display_name: name })
    .eq("id", signedIn.data.user.id);
  if (named.error) throw new Error(`${name}'s name: ${named.error.message}`);
  return person;
}
