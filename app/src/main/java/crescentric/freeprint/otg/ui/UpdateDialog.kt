package crescentric.freeprint.otg.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import crescentric.freeprint.otg.R
import crescentric.freeprint.otg.UpdateInfo
import crescentric.freeprint.otg.Updater
import kotlinx.coroutines.launch

private sealed interface Phase {
    data object Ready : Phase
    data object Downloading : Phase
    data class Failed(val message: String) : Phase
}

/**
 * Offers [info], shows the download's progress and starts the installer when it is done. [onIgnore] is null on a manual
 * check, where the user asked for the update explicitly and an ignore choice makes no sense.
 */
@Composable
fun UpdateDialog(info: UpdateInfo, onDismiss: () -> Unit, onIgnore: (() -> Unit)? = null) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var phase by remember(info) { mutableStateOf<Phase>(Phase.Ready) }
    var progress by remember(info) { mutableFloatStateOf(0f) }

    fun startDownload() {
        phase = Phase.Downloading
        progress = 0f
        scope.launch {
            try {
                val file = Updater.download(context, info) { progress = it }
                if (Updater.install(context, file)) {
                    onDismiss()
                } else {
                    phase = Phase.Failed(context.getString(R.string.update_allow_install))
                }
            } catch (e: Exception) {
                phase = Phase.Failed(e.message ?: e.javaClass.simpleName)
            }
        }
    }

    AlertDialog(
        onDismissRequest = { if (phase != Phase.Downloading) onDismiss() },
        title = { Text(stringResource(R.string.update_found_title, info.versionName)) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (info.notes.isNotBlank()) Text(info.notes)
                when (val current = phase) {
                    Phase.Downloading -> {
                        LinearProgressIndicator(progress = { progress }, modifier = Modifier.fillMaxWidth())
                        Text(stringResource(R.string.update_downloading, (progress * 100).toInt()))
                    }
                    is Phase.Failed -> Text(
                        stringResource(R.string.update_failed, current.message),
                        color = MaterialTheme.colorScheme.error,
                    )
                    Phase.Ready -> Unit
                }
            }
        },
        confirmButton = {
            when (phase) {
                Phase.Ready -> TextButton(onClick = { startDownload() }) { Text(stringResource(R.string.update_button)) }
                is Phase.Failed -> TextButton(onClick = { startDownload() }) { Text(stringResource(R.string.update_retry)) }
                Phase.Downloading -> Unit
            }
        },
        dismissButton = {
            if (phase != Phase.Downloading) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    TextButton(onClick = onDismiss) { Text(stringResource(R.string.update_later)) }
                    if (onIgnore != null) {
                        TextButton(onClick = onIgnore) { Text(stringResource(R.string.update_ignore)) }
                    }
                }
            }
        },
    )
}
