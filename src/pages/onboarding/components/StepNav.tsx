import { Box, ButtonBase, Stack, Typography } from '@mui/material'
import CheckIcon from '@mui/icons-material/Check'

export interface StepNavItem {
  label: string
  sub: string
  complete: boolean
  reachable: boolean
}

interface StepNavProps {
  steps: StepNavItem[]
  active: number
  onSelect: (index: number) => void
}

export const StepNav = ({ steps, active, onSelect }: StepNavProps): JSX.Element => (
  <Stack component="nav" aria-label="Setup steps" spacing={0.5}>
    {steps.map((step, index) => {
      const isActive = index === active
      return (
        <ButtonBase
          key={step.label}
          disabled={!step.reachable}
          onClick={(): void => onSelect(index)}
          aria-current={isActive ? 'step' : undefined}
          sx={{
            justifyContent: 'flex-start',
            gap: 1.5,
            px: 1.5,
            py: 1.25,
            minHeight: 44,
            borderRadius: 2,
            border: 1,
            borderColor: isActive ? 'primary.main' : 'transparent',
            bgcolor: isActive ? 'action.selected' : 'transparent',
            opacity: step.reachable ? 1 : 0.5,
            textAlign: 'left',
            '&:hover': { bgcolor: step.reachable ? 'action.hover' : undefined },
          }}
        >
          <Box
            sx={{
              width: 26,
              height: 26,
              flexShrink: 0,
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 12,
              fontWeight: 700,
              bgcolor: step.complete ? 'success.dark' : isActive ? 'primary.main' : 'action.hover',
              color: step.complete || isActive ? 'common.white' : 'text.secondary',
            }}
          >
            {step.complete ? <CheckIcon sx={{ fontSize: 16 }} /> : index}
          </Box>
          <Box>
            <Typography variant="body2" fontWeight={600}>
              {step.label}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {step.sub}
            </Typography>
          </Box>
        </ButtonBase>
      )
    })}
  </Stack>
)
