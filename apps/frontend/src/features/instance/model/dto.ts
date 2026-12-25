import type {
  EditInstanceDto,
  EditInstanceIconDto,
  ImportInstanceDto,
  NewInstanceDto,
  PackUpdateDto,
} from '@/platform/bindings/instance';

export type NewInstance = NewInstanceDto;

export type PackUpdate = PackUpdateDto;

export type EditInstance = EditInstanceDto;

export type EditInstanceIcon = EditInstanceIconDto;

export type EditInstanceSettings = Omit<EditInstance, 'name'>;

export type ImportInstance = ImportInstanceDto;

export const isEditInstanceSettingsEmpty = (dto: EditInstanceSettings) =>
  Object.values(dto).every((value) => value === undefined);

export const isEditInstanceEmpty = (dto: EditInstance) =>
  isEditInstanceSettingsEmpty(dto) && dto.name === undefined;
