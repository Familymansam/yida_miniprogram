import { Module } from '@nestjs/common';
import { OotdController } from './ootd.controller';
import { OotdService } from './ootd.service';

@Module({
  controllers: [OotdController],
  providers: [OotdService],
  exports: [OotdService],
})
export class OotdModule {}
