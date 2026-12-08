import { useState } from 'react'
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import LockOutlinedIcon from '@mui/icons-material/LockOutlined'
import VisibilityIcon from '@mui/icons-material/Visibility'
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff'
import { toast } from 'react-toastify'
import type { ApiKey } from '~/lib/api/api-keys'

export type MaskableApiKey = Pick<ApiKey, 'key' | 'keyPrefix' | 'keyLast4'>

export const SHOWN_ONCE_NOTE =
  'Keys are only shown once, when they are created or rotated. Rotate a key to get a new one.'

/** `fp_live_••••••••••••1a2b`, from the plaintext when we have it, else the stored prefix/last 4. */
export const maskApiKey = (k: MaskableApiKey): string =>
  k.key
    ? `${k.key.slice(0, 8)}${'•'.repeat(12)}${k.key.slice(-4)}`
    : `${(k.keyPrefix ?? 'fp_live_').slice(0, 8)}${'•'.repeat(12)}${k.keyLast4 ?? '····'}`

/**
 * A key field. The plaintext only exists right after a key is issued: then it
 * can be revealed and copied. Otherwise it is masked, with a lock.
 */
export const ApiKeyValue = ({ apiKey }: { apiKey: MaskableApiKey }): JSX.Element => {
  const [revealed, setRevealed] = useState(false)
  const value = apiKey.key

  const copy = async (): Promise<void> => {
    if (!value) return
    await navigator.clipboard.writeText(value)
    toast.success('Copied to clipboard')
  }

  return (
    <TextField
      size="small"
      value={revealed && value ? value : maskApiKey(apiKey)}
      fullWidth
      InputProps={{
        readOnly: true,
        sx: { fontFamily: 'monospace', fontSize: 13 },
        endAdornment: !value ? (
          <InputAdornment position="end">
            <Tooltip title={SHOWN_ONCE_NOTE}>
              <LockOutlinedIcon fontSize="small" color="disabled" />
            </Tooltip>
          </InputAdornment>
        ) : (
          <InputAdornment position="end">
            <Tooltip title={revealed ? 'Hide' : 'Reveal'}>
              <IconButton size="small" onClick={(): void => setRevealed((r) => !r)}>
                {revealed ? <VisibilityOffIcon fontSize="small" /> : <VisibilityIcon fontSize="small" />}
              </IconButton>
            </Tooltip>
            <Tooltip title="Copy">
              <IconButton size="small" onClick={(): void => void copy()}>
                <ContentCopyIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </InputAdornment>
        ),
      }}
    />
  )
}

/** The warning shown next to a freshly issued key. */
export const CopyNowNote = (): JSX.Element => (
  <Alert severity="warning">Copy it now. You won&apos;t be able to see this key again.</Alert>
)

interface IssuedKeyDialogProps {
  /** The key the API just issued, with its plaintext. Closed while null. */
  apiKey: ApiKey | null
  onClose: () => void
}

/** Shows a newly created key once, for copying. */
export const IssuedKeyDialog = ({ apiKey, onClose }: IssuedKeyDialogProps): JSX.Element => (
  <Dialog open={!!apiKey} onClose={onClose} maxWidth="sm" fullWidth>
    <DialogTitle>API key created</DialogTitle>
    <DialogContent>
      {apiKey && (
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            {apiKey.environmentName || apiKey.environment
              ? `SDKs using this key get the flags of ${apiKey.environmentName ?? apiKey.environment}.`
              : 'SDKs using this key get the flags of every environment.'}{' '}
            Keep it in an environment variable, not in your repository.
          </Typography>
          <ApiKeyValue apiKey={apiKey} />
          <CopyNowNote />
        </Stack>
      )}
    </DialogContent>
    <DialogActions>
      <Button variant="contained" onClick={onClose}>
        Done
      </Button>
    </DialogActions>
  </Dialog>
)
