# Conectar FARO por MCP

FARO publica un servidor MCP HTTP en la URL de Convex con la ruta `/mcp`. El servidor ofrece herramientas para consultar y mantener las funciones del sistema. Convex conserva la autenticación y valida permisos para cada llamada.

## Activarlo

1. Despliega las funciones Convex del proyecto (`npx convex dev` para desarrollo o `npx convex deploy` para producción).
2. Configura `VITE_CONVEX_SITE_URL` en el entorno de compilación de la app con la URL `*.convex.site` del mismo deployment. La URL MCP se muestra en **Mi perfil → Conectar por MCP**.
3. En FARO, inicia sesión y crea una credencial en esa pantalla. La clave se muestra una sola vez, vence en 30 días y se puede revocar desde ahí.
4. En el cliente MCP, agrega una conexión HTTP con esa URL y autenticación **Bearer** usando la credencial generada.

Las herramientas aplican el rol y alcance de la cuenta conectada. Los endpoints públicos sin argumento de sesión se limitan a cuentas administradoras, pastorales o directoras. Los flujos de inicio de sesión, registro público, carga inicial e internas de Convex no se publican como herramientas.

## Protocolo y seguridad

- Streamable HTTP sin estado, JSON-RPC 2.0, `tools/list` y `tools/call`.
- `Authorization: Bearer <credencial>` es obligatorio para listar y llamar herramientas.
- Las claves MCP son sesiones FARO independientes. Iniciar sesión desde el navegador no las invalida; eliminar un usuario sí las revoca.
- Se validan `Origin` cuando llega en la solicitud. El valor predeterminado permite `chatgpt.com` y `chat.openai.com`; agrega orígenes adicionales en `MCP_ALLOWED_ORIGINS` del deployment Convex, separados por comas.
- Se rechazan cuerpos de más de 1 MB. GET responde 405 porque el servidor opera sin stream SSE persistente.

El registro de herramientas es una lista explícita en `convex/mcpTools.ts`; `npm run check:mcp` verifica que cada ruta exista, no sea interna y tenga la política de autenticación declarada.
