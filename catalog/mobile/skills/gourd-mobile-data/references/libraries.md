# Libraries for the data layer

| Concern | Android native | Kotlin Multiplatform |
| --- | --- | --- |
| HTTP | Retrofit + OkHttp, or Ktor client (OkHttp engine) | Ktor client (OkHttp engine on Android, Darwin on iOS) |
| JSON | kotlinx.serialization | kotlinx.serialization |
| Database | Room | Room (KMP) or SQLDelight |
| Key-value | DataStore (Preferences or typed) | DataStore (KMP) or Multiplatform Settings |
| Secure storage | Android Keystore (via a `SecureStore` interface) | `SecureStore` interface: Keystore on Android, Keychain on iOS |
| Images | Coil 3 | Coil 3 (multiplatform) |
| Background sync | WorkManager | WorkManager on Android, BGTaskScheduler on iOS, behind a `SyncScheduler` interface |
| HTTP test double | MockWebServer or Ktor `MockEngine` | Ktor `MockEngine` |
| DB tests | Room in-memory | Room in-memory / SQLDelight in-memory driver |

Pick one per concern for the project and record it in an ADR. `:core:network` and `:core:storage` own the setup (client, JSON, database builders) and know nothing about the app's endpoints or tables; each middleware impl defines its own API interface and DAO or queries.

## `:core:network` hooks

Because core modules don't depend on each other, the network module accepts its collaborators as parameters:

```kotlin
class HttpClientFactory(
    private val config: NetworkConfig,            // base URL, timeouts
    private val logger: HttpLogger,               // fun interface; the app adapts :core:logger to it
    private val tokens: AuthTokenProvider,        // fun interface; :middleware:auth provides it via the app
)
```
