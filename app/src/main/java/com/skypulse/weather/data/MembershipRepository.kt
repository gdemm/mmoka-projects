package com.skypulse.weather.data

import android.annotation.SuppressLint
import android.content.Context
import android.provider.Settings
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import javax.inject.Inject
import javax.inject.Singleton

/** 自编译版占位：公开源码未包含会员模块，此处固定为非会员，不提供激活。 */
enum class ActivationResult { SUCCESS, INVALID_CODE, DEVICE_MISMATCH, NETWORK_ERROR }

@Singleton
class MembershipRepository @Inject constructor(
    @ApplicationContext private val context: Context
) {
    private val _isPremium = MutableStateFlow(false)
    val isPremium: StateFlow<Boolean> = _isPremium.asStateFlow()

    fun activateCode(code: String): ActivationResult = ActivationResult.INVALID_CODE

    @SuppressLint("HardwareIds")
    fun getDeviceId(): String =
        Settings.Secure.getString(context.contentResolver, Settings.Secure.ANDROID_ID).orEmpty()

    fun getActivatedAt(): Long = 0L
}
