import { useState } from 'react'
import type { ReactNode } from 'react'
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  FormControlLabel,
  FormLabel,
  IconButton,
  InputAdornment,
  Menu,
  MenuItem,
  Paper,
  Radio,
  RadioGroup,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import AutorenewIcon from '@mui/icons-material/Autorenew'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import HistoryIcon from '@mui/icons-material/History'
import KeyIcon from '@mui/icons-material/Key'
import ScheduleIcon from '@mui/icons-material/Schedule'
import UndoIcon from '@mui/icons-material/Undo'
import VisibilityIcon from '@mui/icons-material/Visibility'
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff'
import { format, formatDistanceToNow } from 'date-fns'
import { toast } from 'react-toastify'
import { useAuthStore } from '~/stores/auth.store'
import type { ApiKey, ApiKeyStatus, ApiKeyUserRef, RotationReason } from '~/lib/api/api-keys'
import {
  getCurrentApiKey,
  useApiKeys,
  useCreateApiKey,
  useRollbackApiKey,
  useRotateApiKey,
  useUpdateApiKeyExpiry,
} from '~/lib/api/api-keys'

const HOUR_MS = 60 * 60 * 1000
const MANAGE_ROLES = ['owner', 'admin']
const NO_PERMISSION = 'Only organization owners and admins can manage API keys'

const GRACE_OPTIONS: Array<{ hours: number; label: string }> = [
  { hours: 0, label: 'Immediately' },
  { hours: 1, label: 'In 1 hour' },
  { hours: 24, label: 'In 24 hours' },
  { hours: 24 * 7, label: 'In 7 days' },
  { hours: 24 * 30, label: 'In 30 days' },
]

const EXTEND_OPTIONS: Array<{ hours: number; label: string }> = [
  { hours: 24, label: '24 hours from now' },
  { hours: 24 * 7, label: '7 days from now' },
  { hours: 24 * 30, label: '30 days from now' },
]

const mask = (key: string): string => `${key.slice(0, 8)}${'•'.repeat(12)}${key.slice(-4)}`

const ago = (value?: string | null): string =>
  value ? formatDistanceToNow(new Date(value), { addSuffix: true }) : 'never'

const userLabel = (user?: ApiKeyUserRef | string | null): string | null => {
  if (!user || typeof user === 'string') return null
  return [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email
}

const usedRecently = (key: ApiKey): boolean =>
  !!key.lastUsed && Date.now() - new Date(key.lastUsed).getTime() < HOUR_MS

const STATUS_CHIP: Record<ApiKeyStatus, { label: string; color: 'success' | 'warning' | 'default' | 'error' }> = {
  active: { label: 'Active', color: 'success' },
  expiring: { label: 'Expiring', color: 'warning' },
  expired: { label: 'Expired', color: 'default' },
  revoked: { label: 'Revoked', color: 'error' },
}

const useCanManageKeys = (): boolean => {
  const getCurrentOrgRole = useAuthStore((state) => state.getCurrentOrgRole)
  const role = getCurrentOrgRole()
  return !!role && MANAGE_ROLES.includes(role)
}

/** Wraps a disabled button so its tooltip still shows. */
const Gate = ({ allowed, reason, children }: { allowed: boolean; reason: string; children: ReactNode }): JSX.Element =>
  allowed ? (
    <>{children}</>
  ) : (
    <Tooltip title={reason}>
      <span>{children}</span>
    </Tooltip>
  )

const KeyValue = ({ value }: { value: string }): JSX.Element => {
  const [revealed, setRevealed] = useState(false)

  const copy = async (): Promise<void> => {
    await navigator.clipboard.writeText(value)
    toast.success('Copied to clipboard')
  }

  return (
    <TextField
      size="small"
      value={revealed ? value : mask(value)}
      fullWidth
      InputProps={{
        readOnly: true,
        sx: { fontFamily: 'monospace', fontSize: 13 },
        endAdornment: (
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

interface ConfirmDialogProps {
  open: boolean
  title: string
  children: ReactNode
  confirmLabel: string
  color?: 'primary' | 'error' | 'warning'
  isLoading?: boolean
  onClose: () => void
  onConfirm: () => void
}

const ConfirmDialog = ({
  open,
  title,
  children,
  confirmLabel,
  color = 'primary',
  isLoading,
  onClose,
  onConfirm,
}: ConfirmDialogProps): JSX.Element => (
  <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
    <DialogTitle>{title}</DialogTitle>
    <DialogContent>
      <Stack spacing={1.5}>{children}</Stack>
    </DialogContent>
    <DialogActions>
      <Button variant="outlined" onClick={onClose}>
        Cancel
      </Button>
      <Button variant="contained" color={color} onClick={onConfirm} disabled={isLoading}>
        {confirmLabel}
      </Button>
    </DialogActions>
  </Dialog>
)

interface RotateDialogProps {
  open: boolean
  apiKey: ApiKey
  projectId: string
  onClose: () => void
}

const RotateDialog = ({ open, apiKey, projectId, onClose }: RotateDialogProps): JSX.Element => {
  const rotate = useRotateApiKey()
  const [reason, setReason] = useState<RotationReason>('routine')
  const [graceHours, setGraceHours] = useState(24)
  const [issuedKey, setIssuedKey] = useState<ApiKey | null>(null)
  const [previousExpiry, setPreviousExpiry] = useState<string | null>(null)

  const handleClose = (): void => {
    setIssuedKey(null)
    setReason('routine')
    setGraceHours(24)
    onClose()
  }

  const handleReason = (value: RotationReason): void => {
    setReason(value)
    setGraceHours(value === 'compromised' ? 0 : 24)
  }

  const handleRotate = async (): Promise<void> => {
    const result = await rotate.mutateAsync({
      id: apiKey._id,
      projectId,
      data: { reason, gracePeriodHours: graceHours },
    })
    setIssuedKey(result.newKey)
    setPreviousExpiry(result.previousKey.expiresAt ?? null)
  }

  const cutover =
    graceHours === 0
      ? 'The current key stops working immediately. Any app still using it will fail right away.'
      : `Both keys work until ${format(new Date(Date.now() + graceHours * HOUR_MS), 'PPp')}. ` +
        'Deploy the new key everywhere before then.'

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle>{issuedKey ? 'New API key issued' : 'Rotate API key'}</DialogTitle>
      <DialogContent>
        {issuedKey ? (
          <Stack spacing={2}>
            <Alert severity="success">
              Update your apps' SDK configuration with this key.{' '}
              {previousExpiry && new Date(previousExpiry).getTime() > Date.now()
                ? `The previous key keeps working until ${format(new Date(previousExpiry), 'PPp')}.`
                : 'The previous key no longer works.'}
            </Alert>
            <KeyValue value={issuedKey.key} />
            <Typography variant="caption" color="text.secondary">
              Copy it now. Once API keys are hashed at rest, it won't be shown again.
            </Typography>
          </Stack>
        ) : (
          <Stack spacing={2.5} pt={0.5}>
            <Typography variant="body2" color="text.secondary">
              A new key is issued for this project right away. You choose when the current key{' '}
              <Box component="span" fontFamily="monospace">
                {mask(apiKey.key)}
              </Box>{' '}
              stops working.
            </Typography>

            <FormControl>
              <FormLabel>Why are you rotating?</FormLabel>
              <RadioGroup value={reason} onChange={(e): void => handleReason(e.target.value as RotationReason)}>
                <FormControlLabel value="routine" control={<Radio size="small" />} label="Routine rotation" />
                <FormControlLabel
                  value="compromised"
                  control={<Radio size="small" />}
                  label="Key may be compromised (leaked, exposed in code, ex-employee)"
                />
              </RadioGroup>
            </FormControl>

            <FormControl>
              <FormLabel>When should the current key stop working?</FormLabel>
              <RadioGroup value={graceHours} onChange={(e): void => setGraceHours(Number(e.target.value))}>
                {GRACE_OPTIONS.map((option) => (
                  <FormControlLabel
                    key={option.hours}
                    value={option.hours}
                    control={<Radio size="small" />}
                    label={option.label}
                  />
                ))}
              </RadioGroup>
            </FormControl>

            <Alert severity={graceHours === 0 ? 'warning' : 'info'}>{cutover}</Alert>
            {reason === 'compromised' ? (
              <Alert severity="warning">
                A key rotated as compromised can't be restored with rollback afterwards.
              </Alert>
            ) : (
              <Typography variant="caption" color="text.secondary">
                If something breaks, you can roll back to the current key until 7 days after it expires.
              </Typography>
            )}
            {usedRecently(apiKey) && graceHours === 0 && (
              <Alert severity="error">This key was used {ago(apiKey.lastUsed)}. Apps are still relying on it.</Alert>
            )}
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        {issuedKey ? (
          <Button variant="contained" onClick={handleClose}>
            Done
          </Button>
        ) : (
          <>
            <Button variant="outlined" onClick={handleClose}>
              Cancel
            </Button>
            <Button
              variant="contained"
              color={graceHours === 0 ? 'error' : 'primary'}
              startIcon={<AutorenewIcon />}
              onClick={(): void => void handleRotate()}
              disabled={rotate.isPending}
            >
              Rotate key
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  )
}

interface PreviousKeyCardProps {
  previous: ApiKey
  current: ApiKey
  canManage: boolean
}

const PreviousKeyCard = ({ previous, current, canManage }: PreviousKeyCardProps): JSX.Element => {
  const updateExpiry = useUpdateApiKeyExpiry()
  const rollback = useRollbackApiKey()
  const [extendAnchor, setExtendAnchor] = useState<HTMLElement | null>(null)
  const [confirm, setConfirm] = useState<'expire' | 'rollback' | null>(null)

  const isExpiring = previous.status === 'expiring'
  const expiresAt = previous.expiresAt ? new Date(previous.expiresAt) : null

  const handleExtend = async (hours: number): Promise<void> => {
    setExtendAnchor(null)
    const at = new Date(Date.now() + hours * HOUR_MS)
    await updateExpiry.mutateAsync({
      id: previous._id,
      expiresAt: at.toISOString(),
      successMessage: `Previous key now expires ${format(at, 'PPp')}`,
    })
  }

  const handleExpireNow = async (): Promise<void> => {
    await updateExpiry.mutateAsync({
      id: previous._id,
      expiresAt: new Date().toISOString(),
      successMessage: 'Previous key expired',
    })
    setConfirm(null)
  }

  const handleRollback = async (): Promise<void> => {
    await rollback.mutateAsync({ id: current._id })
    setConfirm(null)
  }

  return (
    <Paper variant="outlined" sx={{ p: 2, borderColor: isExpiring ? 'warning.main' : undefined }}>
      <Stack spacing={1.5}>
        <Stack direction="row" alignItems="center" spacing={1}>
          <HistoryIcon fontSize="small" color="action" />
          <Typography variant="subtitle2" sx={{ flexGrow: 1 }}>
            Previous key
          </Typography>
          {previous.status && (
            <Chip size="small" label={STATUS_CHIP[previous.status].label} color={STATUS_CHIP[previous.status].color} />
          )}
        </Stack>

        <Typography variant="body2" fontFamily="monospace" color="text.secondary">
          {mask(previous.key)}
        </Typography>

        <Typography variant="body2">
          {isExpiring && expiresAt
            ? `Stops working ${formatDistanceToNow(expiresAt, { addSuffix: true })} (${format(expiresAt, 'PPp')}).`
            : `Stopped working ${ago(previous.expiresAt)}.`}{' '}
          Last used {ago(previous.lastUsed)}.
        </Typography>

        {previous.rotatedAt && (
          <Typography variant="caption" color="text.secondary">
            Rotated {ago(previous.rotatedAt)}
            {userLabel(previous.rotatedBy) ? ` by ${userLabel(previous.rotatedBy)}` : ''}
            {previous.rotationReason === 'compromised' ? ' · marked as compromised' : ''}
          </Typography>
        )}

        {isExpiring && usedRecently(previous) && (
          <Alert severity="warning">
            This key is still receiving traffic (last used {ago(previous.lastUsed)}). Make sure every app uses the
            new key before it expires, or extend the grace period.
          </Alert>
        )}

        {!isExpiring && current.canRollback && previous.restoreUntil && (
          <Alert severity="info">
            You can still roll back to this key until {format(new Date(previous.restoreUntil), 'PPp')}.
          </Alert>
        )}

        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {isExpiring && (
            <>
              <Gate allowed={canManage} reason={NO_PERMISSION}>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<ScheduleIcon />}
                  disabled={!canManage || updateExpiry.isPending}
                  onClick={(e): void => setExtendAnchor(e.currentTarget)}
                >
                  Change expiry
                </Button>
              </Gate>
              <Menu anchorEl={extendAnchor} open={!!extendAnchor} onClose={(): void => setExtendAnchor(null)}>
                {EXTEND_OPTIONS.map((option) => (
                  <MenuItem key={option.hours} onClick={(): void => void handleExtend(option.hours)}>
                    Expire {option.label}
                  </MenuItem>
                ))}
                <Divider />
                <MenuItem
                  sx={{ color: 'error.main' }}
                  onClick={(): void => {
                    setExtendAnchor(null)
                    setConfirm('expire')
                  }}
                >
                  Expire now
                </MenuItem>
              </Menu>
            </>
          )}
          {current.canRollback && (
            <Gate allowed={canManage} reason={NO_PERMISSION}>
              <Button
                size="small"
                variant="outlined"
                color="warning"
                startIcon={<UndoIcon />}
                disabled={!canManage || rollback.isPending}
                onClick={(): void => setConfirm('rollback')}
              >
                Roll back to this key
              </Button>
            </Gate>
          )}
        </Stack>
      </Stack>

      <ConfirmDialog
        open={confirm === 'expire'}
        title="Expire previous key now?"
        confirmLabel="Expire now"
        color="error"
        isLoading={updateExpiry.isPending}
        onClose={(): void => setConfirm(null)}
        onConfirm={(): void => void handleExpireNow()}
      >
        <Typography variant="body2">
          Any app still using <b>{mask(previous.key)}</b> will start failing immediately.
        </Typography>
        <Typography variant="body2">Last used {ago(previous.lastUsed)}.</Typography>
        {previous.rotationReason !== 'compromised' && (
          <Typography variant="caption" color="text.secondary">
            You can still roll back for 7 days after it expires.
          </Typography>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={confirm === 'rollback'}
        title="Roll back this rotation?"
        confirmLabel="Roll back"
        color="warning"
        isLoading={rollback.isPending}
        onClose={(): void => setConfirm(null)}
        onConfirm={(): void => void handleRollback()}
      >
        <Typography variant="body2">
          <b>{mask(previous.key)}</b> becomes the current key again, with no expiry.
        </Typography>
        <Typography variant="body2">
          The newer key <b>{mask(current.key)}</b> is revoked immediately.
        </Typography>
        {current.lastUsed ? (
          <Alert severity={usedRecently(current) ? 'error' : 'warning'}>
            The newer key was last used {ago(current.lastUsed)}. Apps already using it will stop working.
          </Alert>
        ) : (
          <Alert severity="success">The newer key has never been used, so nothing depends on it yet.</Alert>
        )}
      </ConfirmDialog>
    </Paper>
  )
}

interface ManageApiKeysDrawerProps {
  projectId: string
  projectName: string
}

export const ManageApiKeysDrawer = ({ projectId, projectName }: ManageApiKeysDrawerProps): JSX.Element => {
  const { data: keys, isLoading, isError } = useApiKeys(projectId)
  const createApiKey = useCreateApiKey()
  const canManage = useCanManageKeys()
  const [rotateOpen, setRotateOpen] = useState(false)

  const current = getCurrentApiKey(keys)
  const previous = current ? keys?.find((k) => k.rotatedTo === current._id) : undefined
  const showPrevious =
    !!previous &&
    !!current &&
    (previous.status === 'expiring' || (previous.status === 'expired' && !!current.canRollback))
  const history = (keys ?? []).filter((k) => k._id !== current?._id && !(showPrevious && k._id === previous?._id))

  return (
    <Stack spacing={2}>
      <Typography variant="body2" color="text.secondary">
        SDK API keys for <strong>{projectName}</strong>. Rotate a key to issue a new one while the old key keeps
        working for a grace period, so you can redeploy without downtime.
      </Typography>

      {!canManage && <Alert severity="info">{NO_PERMISSION}. You can view keys but not change them.</Alert>}

      {isLoading && (
        <Box display="flex" justifyContent="center" py={3}>
          <CircularProgress size={24} />
        </Box>
      )}

      {isError && <Alert severity="error">Could not load API keys.</Alert>}

      {keys && !current && (
        <Alert
          severity="warning"
          action={
            <Button
              color="inherit"
              size="small"
              startIcon={<KeyIcon />}
              disabled={createApiKey.isPending}
              onClick={(): void =>
                void createApiKey.mutateAsync({ name: `API Key for ${projectName}`, projectId })
              }
            >
              Generate
            </Button>
          }
        >
          This project has no working API key.
        </Alert>
      )}

      {current && (
        <Paper variant="outlined" sx={{ p: 2 }}>
          <Stack spacing={1.5}>
            <Stack direction="row" alignItems="center" spacing={1}>
              <KeyIcon fontSize="small" color="primary" />
              <Typography variant="subtitle2" sx={{ flexGrow: 1 }}>
                Current key
              </Typography>
              <Chip size="small" label="Active" color="success" />
            </Stack>
            <KeyValue value={current.key} />
            <Typography variant="caption" color="text.secondary">
              Created {ago(current.createdAt)} · Last used {ago(current.lastUsed)}
            </Typography>
            <Box>
              <Gate
                allowed={canManage && !!current.canRotate}
                reason={canManage ? 'Finish or roll back the current rotation first' : NO_PERMISSION}
              >
                <Button
                  size="small"
                  // this theme renders disabled "contained" buttons almost like enabled ones
                  variant={canManage && current.canRotate ? 'contained' : 'outlined'}
                  startIcon={<AutorenewIcon />}
                  disabled={!canManage || !current.canRotate}
                  onClick={(): void => setRotateOpen(true)}
                >
                  Rotate key
                </Button>
              </Gate>
            </Box>
          </Stack>
        </Paper>
      )}

      {current && previous && showPrevious && (
        <PreviousKeyCard previous={previous} current={current} canManage={canManage} />
      )}

      {history.length > 0 && (
        <>
          <Divider />
          <Typography variant="subtitle2">History</Typography>
          <Stack divider={<Divider flexItem />}>
            {history.map((k) => (
              <Stack key={k._id} direction="row" alignItems="center" spacing={1} py={1}>
                <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                  <Typography variant="body2" fontFamily="monospace">
                    {mask(k.key)}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Created {ago(k.createdAt)} · Last used {ago(k.lastUsed)}
                    {k.revokedAt ? ` · Revoked ${ago(k.revokedAt)}` : ''}
                    {userLabel(k.revokedBy) ? ` by ${userLabel(k.revokedBy)}` : ''}
                  </Typography>
                </Box>
                {k.status && (
                  <Chip
                    size="small"
                    variant="outlined"
                    label={STATUS_CHIP[k.status].label}
                    color={STATUS_CHIP[k.status].color}
                  />
                )}
              </Stack>
            ))}
          </Stack>
        </>
      )}

      {current && (
        <RotateDialog
          open={rotateOpen}
          apiKey={current}
          projectId={projectId}
          onClose={(): void => setRotateOpen(false)}
        />
      )}
    </Stack>
  )
}
