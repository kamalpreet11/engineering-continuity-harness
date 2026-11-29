package com.acme.shop.di

import com.acme.core.coroutines.DefaultDispatcherProvider
import com.acme.core.coroutines.DispatcherProvider
import com.acme.core.designsystem.text.MessageHost
import com.acme.core.navigation.Navigator
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.components.ActivityRetainedComponent
import dagger.hilt.android.scopes.ActivityRetainedScoped
import dagger.hilt.components.SingletonComponent
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object AppModule {
    @Provides @Singleton fun dispatchers(): DispatcherProvider = DefaultDispatcherProvider()
    @Provides @Singleton fun messageHost(): MessageHost = MessageHost()
}

@Module
@InstallIn(ActivityRetainedComponent::class)
object NavigationModule {
    @Provides @ActivityRetainedScoped fun navigator(): Navigator = Navigator()
}
