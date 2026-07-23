import "dotenv/config";
import fetch from "node-fetch";
import https from "https";

/**
 * Servicio para manejar la autenticación OAuth2
 */
class HttpsAgent {
  constructor() {
    this.clientId = process.env.IHCE_CLIENT_ID;
    this.clientSecret = process.env.IHCE_CLIENT_SECRET;
    this.tenantId = process.env.IHCE_TENANT_ID;
    this.scope = process.env.IHCE_SCOPE;
    this.subscriptionKey = process.env.IHCE_SUBSCRIPTION_KEY;

    if (!this.clientId || !this.clientSecret || !this.tenantId || !this.scope || !this.subscriptionKey) {
      throw new Error(
        "Faltan variables de entorno IHCE_CLIENT_ID / IHCE_CLIENT_SECRET / IHCE_TENANT_ID / IHCE_SCOPE / IHCE_SUBSCRIPTION_KEY (revisa tu archivo .env)"
      );
    }

    this.agent = new https.Agent({
      rejectUnauthorized: false,
    });
  }

  async getAccessToken() {
    const tokenUrl = `https://login.microsoftonline.com/${this.tenantId}/oauth2/v2.0/token`;

    const response = await fetch(tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: this.clientId,
        client_secret: this.clientSecret,
        grant_type: "client_credentials",
        scope: this.scope,
      }),
    });

    const tokenData = await response.json();
    if (!tokenData.access_token) {
      throw new Error(
        "No se pudo obtener el token de acceso: " + JSON.stringify(tokenData)
      );
    }

    return tokenData.access_token;
  }

  async authenticatedRequest(url, token, subscriptionKey, options = {}) {
    const defaultHeaders = {
      Authorization: `Bearer ${token}`,
      "Ocp-Apim-Subscription-Key": subscriptionKey || this.subscriptionKey,
      Accept: "application/json",
    };

    const mergedOptions = {
      ...options,
      headers: {
        ...defaultHeaders,
        ...options.headers,
      },
      agent: this.agent, // 👈 agregado aquí
    };

    return fetch(url, mergedOptions);
  }

  async authenticatedRequestPOST(url, token, subscriptionKey, body) {
    return fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Ocp-Apim-Subscription-Key": subscriptionKey || this.subscriptionKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
      agent: this.agent, // 👈 corregido con coma
    });
  }
}

export default new HttpsAgent();
