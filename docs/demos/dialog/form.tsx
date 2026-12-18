import {
  Button,
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPopup,
  DialogTitle,
  DialogTrigger,
  Field,
  FieldGroup,
  FieldLabel,
  Input,
  Switch,
} from '@gedatou/cadenza-ui'
import type { ReactElement } from 'react'
import { useState } from 'react'

// A form dialog: the fields and the footer share one <form>, so the submit
// button is inside it and Enter in a field submits. The form is a direct child
// of DialogPopup and keeps the popup's spacing — the switch row at the bottom
// does not run into the footer's border.
export default function FormDemo(): ReactElement {
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>New programme</DialogTrigger>
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>New programme</DialogTitle>
          <DialogDescription>Shown on the season page once published.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={event => {
            event.preventDefault()
            setOpen(false)
          }}
        >
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="dialog-form-title">Title</FieldLabel>
              <Input id="dialog-form-title" placeholder="Gaspard de la nuit" />
            </Field>
            <Field>
              <FieldLabel htmlFor="dialog-form-hall">Hall</FieldLabel>
              <Input id="dialog-form-hall" placeholder="Salle Pleyel" />
            </Field>
            <Field className="justify-between" orientation="horizontal">
              <FieldLabel htmlFor="dialog-form-published">Published</FieldLabel>
              <Switch defaultChecked id="dialog-form-published" />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
            <Button type="submit">Save</Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  )
}
