# Authentication

Partners sign in to their private shared board and sign out.

## Sub-features

- `auth-a`, `auth-b`: each fixture partner signs in.
- `auth-out`: sign out and return to the login screen.

## How to get to it (user POV)

Open the app; use the login form. From the board choose `Cerrar sesión`.

## Driving it with playwright-cli

Preconditions: the isolated demo is ready and the named browser was opened as described in the skill.

- Capture the login form: `playwright-cli -s=verify-couple snapshot --filename="$VERIFY_EVIDENCE/login.yaml"`.
- Fill `Correo electrónico` with `partner-a@example.test` and `Contraseña` with `local-demo-password-a`; click `Entrar` using snapshot refs or `getByRole` selectors. Expect `Nuestro día`, `Nueva tarea` and `Actualizado`.
- Capture action transcript, `snapshot --filename="$VERIFY_EVIDENCE/signed-in.yaml"` and `screenshot --filename="$VERIFY_EVIDENCE/signed-in.png"` with the same session prefix.
- Click `Cerrar sesión` and capture `snapshot --filename="$VERIFY_EVIDENCE/signed-out.yaml"`; expect `Iniciar sesión` and no board controls. Repeat independently with partner B and `local-demo-password-b`.

## Gotchas

- Fixture credentials work only with the local emulator. Do not record filled password fields or storage state in evidence.
- A successful login page alone does not prove authorized board loading. Capture the resulting board.
