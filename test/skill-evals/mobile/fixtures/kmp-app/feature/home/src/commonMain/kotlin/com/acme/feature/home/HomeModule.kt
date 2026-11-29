package com.acme.feature.home

import com.acme.core.designsystem.atom.AppText
import com.acme.feature.home.api.HomeKey
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.modules.SerializersModule
import kotlinx.serialization.modules.polymorphic
import kotlinx.serialization.modules.subclassesOfSealed
import androidx.navigation3.runtime.NavKey
import org.koin.core.annotation.KoinExperimentalAPI
import org.koin.core.qualifier.named
import org.koin.dsl.module
import org.koin.dsl.navigation3.navigation

@OptIn(KoinExperimentalAPI::class, ExperimentalSerializationApi::class)
val homeModule = module {
    navigation<HomeKey.Main> { AppText("Notes") }

    single(named<HomeKey>()) {
        SerializersModule { polymorphic(NavKey::class) { subclassesOfSealed<HomeKey>() } }
    }
}
