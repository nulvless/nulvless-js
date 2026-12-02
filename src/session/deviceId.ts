import type { NulvlessStorage } from '../storage/types'

export class DeviceId {
  private value?: Promise<string>

  constructor(
    private readonly storage: NulvlessStorage,
    private readonly key: string,
  ) {}

  get(): Promise<string> {
    this.value ??= this.loadOrCreate()
    return this.value
  }

  private async loadOrCreate(): Promise<string> {
    const stored = await this.storage.getItem(this.key)
    if (stored) return stored

    const created = crypto.randomUUID()
    await this.storage.setItem(this.key, created)
    return created
  }
}
