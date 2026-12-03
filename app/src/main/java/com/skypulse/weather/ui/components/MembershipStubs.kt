package com.skypulse.weather.ui.components

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.skypulse.weather.data.ActivationResult

// 自编译版占位：公开源码未包含会员界面。

enum class MembershipRole { Free, Premium }

@Composable
fun MembershipDialog(
    onDismiss: () -> Unit,
    onActivate: (String) -> ActivationResult,
    deviceId: String
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("会员") },
        text = { Text("这是自编译测试版，不含会员功能。需要会员请使用作者的官方版本。") },
        confirmButton = { TextButton(onClick = onDismiss) { Text("知道了") } }
    )
}

@Composable
fun FreeUserCard(onUpgrade: () -> Unit) {
    Card(modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp)) {
            Text("自编译测试版", style = MaterialTheme.typography.titleMedium)
            Text("不含会员功能", style = MaterialTheme.typography.bodySmall)
        }
    }
}

@Composable
fun VipStatusCard(deviceId: String, onMembershipCenter: () -> Unit) {
    FreeUserCard(onUpgrade = onMembershipCenter)
}

@Composable
fun RoleCompareCard(role: MembershipRole, selected: Boolean, modifier: Modifier = Modifier) {
    Card(modifier = modifier) {
        Text(
            if (role == MembershipRole.Free) "免费版" else "会员（官方版）",
            modifier = Modifier.padding(16.dp)
        )
    }
}

@Composable
fun VipUpgradeButton(text: String, enabled: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier) {
    Button(onClick = onClick, enabled = false, modifier = modifier.fillMaxWidth()) {
        Text("自编译版不支持升级")
    }
}

@Composable
fun VipBadge(modifier: Modifier = Modifier) {}
