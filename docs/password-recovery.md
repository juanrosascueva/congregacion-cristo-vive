# Recuperación de contraseña

FARO envía enlaces de recuperación por correo usando la API de Resend. Configura estas variables en cada despliegue Convex:

- `RESEND_API_KEY`: clave secreta de Resend.
- `FARO_EMAIL_FROM`: remitente verificado en Resend, por ejemplo `FARO <accesos@tu-dominio.com>`.
- `FARO_PUBLIC_APP_URL`: origen público donde se abre FARO.

Para desarrollo, usa `http://localhost:5173` como `FARO_PUBLIC_APP_URL`. En producción, usa `https://congregacion-cristo-vive.vercel.app`. Define la clave de Resend de forma interactiva para evitar incluirla en el historial del shell:

```powershell
npx convex env set RESEND_API_KEY --deployment kindred-dodo-201
npx convex env set FARO_EMAIL_FROM --deployment kindred-dodo-201
npx convex env set FARO_PUBLIC_APP_URL --deployment kindred-dodo-201

npx convex env set RESEND_API_KEY --deployment honorable-moose-495
npx convex env set FARO_EMAIL_FROM --deployment honorable-moose-495
npx convex env set FARO_PUBLIC_APP_URL --deployment honorable-moose-495
```

El dominio del remitente debe estar verificado en Resend. La pantalla responde igual para correos registrados y no registrados. Los tokens son aleatorios, se guardan como hash, vencen a los 30 minutos, son de un solo uso y permiten hasta tres solicitudes por hora. Al completar el cambio, FARO invalida todas las sesiones existentes.
