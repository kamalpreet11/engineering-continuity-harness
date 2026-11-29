# Module templates

Replace `acme` with the project slug, `profile` / `user` with the module name.

## Feature, Android native

```kotlin
// feature/profile-api/build.gradle.kts
plugins { alias(libs.plugins.acme.feature.api) }
android { namespace = "com.acme.feature.profile.api" }

// feature/profile-api/src/main/kotlin/com/acme/feature/profile/api/ProfileKeys.kt
@Serializable data object ProfileKey : NavKey
@Serializable data class EditProfileKey(val userId: String) : NavKey
```

```kotlin
// feature/profile/build.gradle.kts
plugins { alias(libs.plugins.acme.feature.impl) }       // adds :feature:profile-api, designsystem, navigation, Orbit, Hilt
android { namespace = "com.acme.feature.profile" }
dependencies {
    implementation(projects.middleware.userApi)
    implementation(projects.feature.settingsApi)
    testImplementation(testFixtures(projects.middleware.userApi))
}
```

```
feature/profile/src/main/kotlin/com/acme/feature/profile/
  overview/ProfileContract.kt       State, SideEffect
  overview/ProfileViewModel.kt      @HiltViewModel, OrbitContainerHost; takes use cases only
  domain/ObserveCurrentUserUseCase.kt, domain/UpdateUserNameUseCase.kt
  overview/ProfileRoute.kt          route + stateless ProfileScreen + previews
  edit/...                          same shape
  navigation/ProfileGraphProvider.kt
  di/ProfileNavigationModule.kt     @Binds @IntoSet NavGraphProvider
feature/profile/src/test/kotlin/com/acme/feature/profile/
  overview/ProfileViewModelTest.kt
  domain/UpdateUserNameUseCaseTest.kt
```

## Feature, KMP

```kotlin
// feature/profile-api/build.gradle.kts
plugins { alias(libs.plugins.acme.kmp.feature.api) }

// commonMain: ProfileKey.kt
@Serializable
sealed interface ProfileKey : NavKey {
    @Serializable data object Overview : ProfileKey
    @Serializable data class Edit(val userId: String) : ProfileKey
}
```

```kotlin
// feature/profile/build.gradle.kts
plugins { alias(libs.plugins.acme.kmp.feature.impl) }
kotlin {
    sourceSets {
        commonMain.dependencies {
            implementation(projects.middleware.userApi)
            implementation(projects.feature.settingsApi)
        }
        commonTest.dependencies { implementation(projects.middleware.userTesting) }
    }
}
```

```
feature/profile/src/commonMain/kotlin/com/acme/feature/profile/
  overview/ProfileContract.kt, ProfileViewModel.kt, ProfileRoute.kt
  edit/...
  domain/ObserveCurrentUserUseCase.kt, domain/UpdateUserNameUseCase.kt
  di/ProfileModule.kt               val profileModule = module { factoryOf(::ObserveCurrentUserUseCase); viewModelOf(...); navigation<...> { }; single(named<ProfileKey>()) { SerializersModule { ... } } }
feature/profile/src/commonTest/kotlin/com/acme/feature/profile/
  overview/ProfileViewModelTest.kt
```

## Middleware

```kotlin
// middleware/user-api: UserRepository.kt, User.kt, UserError.kt (see gourd-mobile-data)
// middleware/user-api testFixtures (Android) or middleware/user-testing commonMain (KMP):
class FakeUserRepository : UserRepository {
    var currentUser: Flow<User> = emptyFlow()
    var refreshResult: DataResult<Unit> = DataResult.Success(Unit)
    override fun observeCurrentUser() = currentUser
    override suspend fun refresh() = refreshResult
    override suspend fun updateName(name: String) = DataResult.Success(User("1", name, null))
}

// middleware/user: DefaultUserRepository.kt (internal), remote/UserApi.kt, local/UserDao.kt, mapping/UserMappers.kt, di/UserModule.kt
```

## Core

```kotlin
// core/logger/build.gradle.kts
plugins { alias(libs.plugins.acme.core) }               // no projects.* dependencies, ever
```
