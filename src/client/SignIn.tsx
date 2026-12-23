import { useState, type SyntheticEvent } from "react";
import { signInWithEmailAndPassword } from "firebase/auth";
import { auth, authReady } from "./auth";
import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";
import { Label } from "./components/ui/label";

export function SignIn({ notice = "" }: { notice?: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await authReady;
      await signInWithEmailAndPassword(auth, email, password);
    } catch {
      setError("No se pudo iniciar sesión. Revisa tus datos.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="mx-auto my-[clamp(3rem,12vh,8rem)] w-[min(100%-2rem,29rem)] max-w-[60rem] rounded-2xl border border-solid border-[#dce7df] bg-white p-[clamp(1.5rem,5vw,2.5rem)] shadow-[0_12px_35px_#2854410d]">
      <h1 className="!mb-3 !text-[2rem]">Iniciar sesión</h1>
      <p className="text-[#506b61]">
        Este tablero es privado para dos personas. Usa la cuenta que se te
        proporcionó.
      </p>
      <form
        onSubmit={(event) => {
          void submit(event);
        }}
      >
        <Label>
          Correo electrónico{" "}
          <Input
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
            }}
          />
        </Label>
        <Label>
          Contraseña{" "}
          <Input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
            }}
          />
        </Label>
        {(error || notice) && <p role="alert">{error || notice}</p>}
        <Button disabled={busy} type="submit">
          Entrar
        </Button>
      </form>
    </main>
  );
}
