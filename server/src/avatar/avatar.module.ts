import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { AvatarController } from './avatar.controller';
import { SeedanceService } from './seedance.service';

@Module({
  imports: [
    MulterModule.register({
      storage: require('multer').memoryStorage(),
    }),
  ],
  controllers: [AvatarController],
  providers: [SeedanceService],
})
export class AvatarModule {}
