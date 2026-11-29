package com.acme.middleware.user.di

import com.acme.middleware.user.DefaultUserRepository
import com.acme.middleware.user.api.UserRepository
import dagger.Binds
import dagger.Module
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
abstract class UserModule {
    @Binds @Singleton
    internal abstract fun bindUserRepository(impl: DefaultUserRepository): UserRepository
}
