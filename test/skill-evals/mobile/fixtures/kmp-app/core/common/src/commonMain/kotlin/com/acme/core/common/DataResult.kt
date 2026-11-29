package com.acme.core.common

sealed interface DataResult<out T> {
    data class Success<T>(val value: T) : DataResult<T>
    data class Failure(val error: DataError) : DataResult<Nothing>
}

sealed interface DataError {
    data object Storage : DataError
    data object Network : DataError
    data object Unknown : DataError
}
