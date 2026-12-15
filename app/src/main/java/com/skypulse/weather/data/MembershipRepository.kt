package com.skypulse.weather.data

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import javax.inject.Inject
import javax.inject.Singleton

/** 自用版全部功能直接解锁（用自己的彩云 Token）。 */
@Singleton
class MembershipRepository @Inject constructor() {
    private val _isPremium = MutableStateFlow(true)
    val isPremium: StateFlow<Boolean> = _isPremium.asStateFlow()
}
