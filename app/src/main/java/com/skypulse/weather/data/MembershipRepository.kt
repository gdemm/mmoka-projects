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

/** 自编译版：公开源码未包含会员模块，自用版全部功能直接解锁（用自己的彩云 Token）。 */
enum class ActivationResult { SUCCESS, INVALID_CODE, DEVICE_MISMATCH, NETWORK_ERROR }

@Singleton
class MembershipRepository @Inject constructor(
    @ApplicationContext private val context: Context
) {
    private val _isPremium = MutableStateFlow(true)
    val isPremium: StateFlow<Boolean> = _isPremium.asStateFlow()

    fun activateCode(code: String): ActivationResult = ActivationResult.SUCCESS

    @SuppressLint("HardwareIds")
    fun getDeviceId(): String =
        Settings.Secure.getString(context.contentResolver, Settings.Secure.ANDROID_ID).orEmpty()

    fun getActivatedAt(): Long = 0L
}
