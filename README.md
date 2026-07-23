# VISOR MINISTERIO V3 PARA PRESTADORES

Servidor Express modularizado para integración con servicios FHIR del Ministerio de Salud de Colombia. Proporciona acceso completo a los Registros de Datos de Atención (RDA) con soporte para múltiples tipos de recursos FHIR.

---

## Estructura del Proyecto

```
VISOR MINISTERIO V3 PARA PRESTADORES/
├── src/
│   ├── assets/
│   │   ├── logo 2026.png
│   │   └── Sin título.png
│   ├── pages/
│   │   └── visor.html               # Interfaz web principal del visor
│   ├── public/
│   │   ├── consultas_rda.js         # Lógica frontend con visualización de recursos
│   │   └── styles.css               # Estilos de la aplicación
│   ├── routes/
│   │   ├── documentReference.js     # Rutas para DocumentReference
│   │   └── index.js                 # Rutas FHIR principales
│   ├── services/
│   │   ├── httpsAgent.js            # Servicio de autenticación OAuth2
│   │   └── services.js              # Servicio principal FHIR
│   └── .html                        # Archivo HTML raíz
├── index.js                         # Servidor principal Express
├── package.json
├── package-lock.json
└── README.md
```

---

## Instalación

```bash
npm install
```

## Dependencias Principales

- `express` — Framework web
- `node-fetch` — Cliente HTTP
- `cors` — Middleware CORS
- `dotenv` — Gestión de variables de entorno

---

## Uso

### Desarrollo
```bash
npm run dev
```

### Producción
```bash
npm start
```

El servidor se ejecuta en `http://localhost:3001` (configurable vía `PORT`).

---

## Autenticación

Todos los endpoints requieren tres parámetros de autenticación:

- `clientId` — Client ID de Azure AD
- `clientSecret` — Client Secret de Azure AD
- `subscriptionKey` — Clave de suscripción APIM

**Métodos de envío:**
- `GET` → Query parameters
- `POST` → Body JSON

---

## Endpoints Principales

### 1. Consulta RDA Dual (Paciente + Encuentros)

**`POST /api/fhir/composition`**

Consulta ambas RDA (paciente y encuentros clínicos) en paralelo y obtiene todos los recursos referenciados.

**Request:**
```json
{
  "clientId": "xxx",
  "clientSecret": "xxx",
  "subscriptionKey": "xxx",
  "payload": {
    "resourceType": "Parameters",
    "parameter": [
      {
        "name": "tipoDocumentoIdentificacion",
        "valueCodeableConcept": {
          "coding": [{ "system": "https://fhir.minsalud.gov.co/rda/CodeSystem/TipoDocumentoIdentificacion", "code": "CC" }]
        }
      },
      { "name": "numeroDocumentoIdentificacion", "valueString": "123456789" },
      { "name": "fechaInicioAtencion", "valueDate": "2020-01-01" },
      { "name": "fechaFinAtencion", "valueDate": "2025-12-31" }
    ]
  }
}
```

---

### 2. Obtener Composition Individual

**`GET /api/fhir/composition/:id`**

Obtiene un Composition específico por ID.

```
GET /api/fhir/composition/comp-123?clientId=xxx&clientSecret=xxx&subscriptionKey=xxx
```

---

### 3. Obtener Documento Completo (`$document`)

**`GET /api/fhir/composition/:id/document`**

Ejecuta la operación `$document` sobre un Composition, retornando un Bundle con todos los recursos relacionados.

---

### 4. Obtener Patient

**`GET /api/fhir/patient/:id`**

Obtiene un recurso Patient por ID.

```
GET /api/fhir/patient/CC-123456789?clientId=xxx&clientSecret=xxx&subscriptionKey=xxx
```

---

### 5. DocumentReference

Rutas disponibles en `src/routes/documentReference.js` para gestión de referencias documentales y descarga de archivos adjuntos.

---

### 6. Paginación con Acumulación

**`GET /api/fhir/pagina`**

Carga la siguiente/anterior página de resultados manteniendo recursos referenciados acumulados.

**Parámetros:**
- `url` — Link `next` o `prev` del Bundle
- `patientId` o `sessionId` — Identificador para mantener el estado entre páginas

---

## Recursos FHIR Soportados

El sistema procesa y visualiza **17 tipos de recursos FHIR**:

### Recursos Básicos
1. **Patient** — Pacientes
2. **Practitioner** — Profesionales de salud
3. **PractitionerRole** — Roles de profesionales
4. **Organization** — Organizaciones (EPS, IPS)
5. **Location** — Sedes de atención (códigos REPS)

### Recursos Clínicos
6. **Encounter** — Encuentros clínicos (consultas, hospitalizaciones)
7. **Condition** — Diagnósticos (ICD-10)
8. **AllergyIntolerance** — Alergias e intolerancias
9. **Observation** — Observaciones clínicas (incapacidades, ocupación, resultados)
10. **RiskAssessment** — Factores de riesgo

### Recursos de Medicación
11. **MedicationStatement** — Medicamentos reportados
12. **MedicationAdministration** — Administraciones de medicamentos
13. **MedicationRequest** — Órdenes de medicamentos

### Recursos de Procedimientos
14. **Procedure** — Procedimientos realizados (CUPS)
15. **ServiceRequest** — Solicitudes de servicios

### Recursos de Historial
16. **FamilyMemberHistory** — Antecedentes familiares
17. **DocumentReference** — Referencias documentales

---

## Arquitectura del Backend

### Servidor Principal (`index.js`)
Punto de entrada Express. Configura middleware (CORS, JSON), registra rutas y levanta el servidor.

### Servicio FHIR (`src/services/services.js`)

Métodos principales:
- `consultarRDAPaciente()` — Consulta RDA de antecedentes
- `consultarRDAEncuentros()` — Consulta RDA de encuentros
- `consultarRDACompleto()` — Consulta ambas en paralelo
- `obtenerRecursosReferenciados()` — Obtiene todos los recursos relacionados
- `categorizeResource()` — Categoriza y deduplica recursos por tipo

**Deduplicación:**
```javascript
categorizeResource(resource, referencedResources) {
  const exists = referencedResources[category].some(
    existing => existing.id === resource.id
  );
  if (!exists) {
    referencedResources[category].push(resource);
  }
}
```

### Autenticación OAuth2 (`src/services/httpsAgent.js`)
Gestiona la obtención y renovación de tokens OAuth2 con Azure AD para autenticar las llamadas al servidor FHIR del Ministerio.

### Rutas (`src/routes/`)
- `index.js` — Rutas principales FHIR (`composition`, `patient`, `pagina`)
- `documentReference.js` — Rutas especializadas para DocumentReference

### Frontend (`src/pages/visor.html` + `src/public/`)
- `visor.html` — Interfaz web principal del visor
- `consultas_rda.js` — Lógica de visualización de 17 tipos de recursos FHIR
- `styles.css` — Estilos de la aplicación

**Características del frontend:**
- ✅ 17 tipos de recursos renderizados profesionalmente
- ✅ Badges dinámicos de estado con colores semánticos
- ✅ Filtrado inteligente por encounter actual
- ✅ Deduplicación automática de recursos
- ✅ Layout responsive (Bootstrap 5)
- ✅ Iconos contextuales (Boxicons)
- ✅ Formato de fechas localizado
- ✅ Escape de HTML para seguridad
- ✅ Extensiones MinSalud completamente soportadas

---

## Configuración

### Variables de Entorno

```bash
PORT=3001
NODE_ENV=pre production
```

### URLs FHIR

**Base URL:**
```
https://sandbox.ihcecol.gov.co/ihce
```

**Endpoints OAuth2:**
- Token: `https://login.microsoftonline.com/{tenant}/oauth2/v2.0/token`
- Scope: `api://ca9a5155-3135-4e44-a644-b92175eb4d21/.default`

---

## Perfiles MinSalud Soportados

| Perfil | Descripción |
|--------|-------------|
| `CompositionAntecedentesRDA` | Antecedentes del paciente |
| `CompositionEpiRDA` | Epicrisis |
| `EncounterRDA` | Encuentro clínico completo |
| `ConditionRDA` | Diagnósticos |
| `AllergyIntoleranceRDA` | Alergias e intolerancias |
| `MedicationStatementRDA` | Medicamentos reportados |
| `MedicationAdministrationRDA` | Administraciones |
| `MedicationRequestRDA` | Órdenes de medicamentos |
| `ProcedureRDA` | Procedimientos CUPS |
| `OtherTechnologyProcedureRDA` | Otras tecnologías |
| `AttendanceAllowanceRDA` | Incapacidades |
| `PatientOccupationAtEncounterRDA` | Ocupación |
| `ProcedureResultRDA` | Resultados de procedimientos |
| `ServiceRequestRDA` | Solicitudes de servicio |

---

## Sistemas de Codificación Soportados

- **ICD-10** — Diagnósticos
- **CUPS** — Procedimientos
- **LOINC** — Documentos y observaciones
- **SNOMED CT** — Términos clínicos
- **ATC** — Medicamentos
- **CIUO** — Ocupaciones

---

## Seguridad

- ✅ Validación de credenciales en todos los endpoints
- ✅ Escape de HTML en visualización
- ✅ CORS configurado
- ✅ Manejo seguro de tokens OAuth2
- ✅ Proxy autenticado para descargas

## Rendimiento

- ✅ Consultas paralelas (RDA paciente + encuentros)
- ✅ Deduplicación automática de recursos
- ✅ Caché de recursos entre páginas
- ✅ Índices para búsquedas rápidas

---

## Manejo de Errores

```json
{ "error": "Error en Composition", "details": "HTTP 404: Not Found" }
{ "error": "Faltan credenciales", "details": "clientId, clientSecret, subscriptionKey son requeridos" }
{ "error": "Error del servidor FHIR (paciente)", "status": 500, "details": "..." }
```

---

## Licencia

Ministerio de Salud de Colombia — Sistema RDA

---

**Versión:** 3.0.0  
**Última actualización:** 2026