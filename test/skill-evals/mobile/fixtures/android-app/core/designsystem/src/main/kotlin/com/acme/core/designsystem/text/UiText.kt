package com.acme.core.designsystem.text

import androidx.annotation.StringRes
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.receiveAsFlow

sealed interface UiText {
    data class Resource(@StringRes val id: Int) : UiText
    data class Raw(val value: String) : UiText

    @Composable
    fun asString(): String = when (this) {
        is Resource -> stringResource(id)
        is Raw -> value
    }
}

/** App-wide snackbar messages; the root scaffold collects [messages]. */
class MessageHost {
    private val channel = Channel<UiText>(Channel.BUFFERED)
    val messages: Flow<UiText> = channel.receiveAsFlow()
    fun show(message: UiText) { channel.trySend(message) }
}
